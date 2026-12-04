-- ============================================================================
-- Volante App - Hardening Financeiro (Fonte Única da Verdade + Auditoria)
-- Execute este script uma única vez no SQL Editor do Supabase.
-- ============================================================================

BEGIN;

-- 1. Colunas explícitas de status e auditoria em `expenses`
ALTER TABLE public.expenses
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'approved',
  ADD COLUMN IF NOT EXISTS requested_amount numeric,
  ADD COLUMN IF NOT EXISTS approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS approved_by text;

-- Backfill seguro para despesas legadas que usavam prefixo na descrição
UPDATE public.expenses
SET
  status = 'pending',
  requested_amount = COALESCE(
    requested_amount,
    NULLIF((regexp_match(description, '^\[PENDENTE:\s*R\$\s*([\d.]+)\]'))[1], '')::numeric
  )
WHERE description LIKE '[PENDENTE:%'
  AND status <> 'pending';

UPDATE public.expenses
SET status = 'rejected'
WHERE description LIKE '[RECUSADO]%'
  AND status <> 'rejected';

-- 2. Tabela de histórico/auditoria de saldo (`account_balance_logs`)
-- Registra saldo_antes, delta e saldo_depois de TODA movimentação (automática ou manual).
CREATE TABLE IF NOT EXISTS public.account_balance_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES public.accounts(id) ON DELETE CASCADE,
  account_name text,
  source_table text NOT NULL, -- 'appointments' | 'expenses' | 'transfers' | 'manual'
  source_id uuid,
  operation text NOT NULL,    -- 'INSERT' | 'UPDATE' | 'DELETE' | 'TRANSFER_OUT' | 'TRANSFER_IN' | 'MANUAL'
  description text,
  delta numeric NOT NULL,
  balance_before numeric NOT NULL,
  balance_after numeric NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_account_balance_logs_account_created
  ON public.account_balance_logs (account_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_account_balance_logs_created
  ON public.account_balance_logs (created_at DESC);

ALTER TABLE public.account_balance_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Admins podem ler logs de saldo" ON public.account_balance_logs;
CREATE POLICY "Admins podem ler logs de saldo"
  ON public.account_balance_logs
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = 'admin'
    )
  );

-- 3. Remover triggers financeiros antigos em expenses, appointments, transfers e accounts
-- (Remove apenas triggers cujas funções manipulam a tabela `accounts`, preservando outros triggers.)
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN
    SELECT
      t.tgname,
      c.relname AS table_name
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_proc p ON p.oid = t.tgfoid
    WHERE n.nspname = 'public'
      AND c.relname IN ('expenses', 'appointments', 'transfers', 'accounts')
      AND NOT t.tgisinternal
      AND (
        pg_get_functiondef(p.oid) ILIKE '%accounts%'
        OR t.tgname LIKE 'trg_volante_%'
      )
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I;', r.tgname, r.table_name);
  END LOOP;
END $$;

-- 4. Função auxiliar atômica para aplicar delta no saldo e gravar log
CREATE OR REPLACE FUNCTION public.apply_account_balance_delta(
  p_account_id uuid,
  p_delta numeric,
  p_source_table text,
  p_source_id uuid,
  p_operation text,
  p_description text
)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before numeric;
  v_after numeric;
  v_name text;
BEGIN
  IF p_account_id IS NULL OR COALESCE(p_delta, 0) = 0 THEN
    RETURN NULL;
  END IF;

  -- Trava a linha da conta para evitar condição de corrida
  SELECT COALESCE(balance, 0), name
    INTO v_before, v_name
  FROM public.accounts
  WHERE id = p_account_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  v_after := ROUND((v_before + p_delta)::numeric, 2);

  PERFORM set_config('app.in_balance_helper', '1', true);

  UPDATE public.accounts
  SET balance = v_after
  WHERE id = p_account_id;

  INSERT INTO public.account_balance_logs (
    account_id, account_name, source_table, source_id, operation, description, delta, balance_before, balance_after
  ) VALUES (
    p_account_id, v_name, p_source_table, p_source_id, p_operation, p_description, ROUND(p_delta::numeric, 2), ROUND(v_before::numeric, 2), v_after
  );

  RETURN v_after;
END;
$$;

-- 5. Trigger para logar alterações manuais diretas em accounts.balance
CREATE OR REPLACE FUNCTION public.trg_fn_log_manual_account_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_before numeric := COALESCE(OLD.balance, 0);
  v_after numeric := COALESCE(NEW.balance, 0);
  v_delta numeric := ROUND((v_after - v_before)::numeric, 2);
BEGIN
  IF current_setting('app.in_balance_helper', true) = '1' THEN
    RETURN NEW;
  END IF;

  IF v_delta <> 0 THEN
    INSERT INTO public.account_balance_logs (
      account_id, account_name, source_table, source_id, operation, description, delta, balance_before, balance_after
    ) VALUES (
      NEW.id, NEW.name, 'manual', NEW.id, 'MANUAL', 'Ajuste manual de saldo', v_delta, ROUND(v_before::numeric, 2), ROUND(v_after::numeric, 2)
    );
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_volante_accounts_manual_log
  AFTER UPDATE OF balance ON public.accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_log_manual_account_balance();

-- 6. Trigger unificado para `expenses` (INSERT / UPDATE / DELETE)
CREATE OR REPLACE FUNCTION public.trg_fn_expenses_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_amt numeric := 0;
  v_new_amt numeric := 0;
BEGIN
  IF TG_OP = 'INSERT' THEN
    v_new_amt := CASE WHEN COALESCE(NEW.status, 'approved') = 'approved' THEN COALESCE(NEW.amount, 0) ELSE 0 END;
    IF NEW.account_id IS NOT NULL AND v_new_amt <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        NEW.account_id, -v_new_amt, 'expenses', NEW.id, 'INSERT', COALESCE(NEW.description, 'Despesa')
      );
    END IF;
    RETURN NEW;

  ELSIF TG_OP = 'DELETE' THEN
    v_old_amt := CASE WHEN COALESCE(OLD.status, 'approved') = 'approved' THEN COALESCE(OLD.amount, 0) ELSE 0 END;
    IF OLD.account_id IS NOT NULL AND v_old_amt <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        OLD.account_id, v_old_amt, 'expenses', OLD.id, 'DELETE', 'Exclusão: ' || COALESCE(OLD.description, 'Despesa')
      );
    END IF;
    RETURN OLD;

  ELSIF TG_OP = 'UPDATE' THEN
    v_old_amt := CASE WHEN COALESCE(OLD.status, 'approved') = 'approved' THEN COALESCE(OLD.amount, 0) ELSE 0 END;
    v_new_amt := CASE WHEN COALESCE(NEW.status, 'approved') = 'approved' THEN COALESCE(NEW.amount, 0) ELSE 0 END;

    IF OLD.account_id IS NOT DISTINCT FROM NEW.account_id THEN
      IF NEW.account_id IS NOT NULL AND (v_old_amt - v_new_amt) <> 0 THEN
        PERFORM public.apply_account_balance_delta(
          NEW.account_id,
          v_old_amt - v_new_amt,
          'expenses',
          NEW.id,
          CASE WHEN OLD.status = 'pending' AND NEW.status = 'approved' THEN 'APPROVE' ELSE 'UPDATE' END,
          COALESCE(NEW.description, 'Despesa')
        );
      END IF;
    ELSE
      IF OLD.account_id IS NOT NULL AND v_old_amt <> 0 THEN
        PERFORM public.apply_account_balance_delta(
          OLD.account_id, v_old_amt, 'expenses', OLD.id, 'UPDATE', 'Estorno (troca de conta): ' || COALESCE(OLD.description, 'Despesa')
        );
      END IF;
      IF NEW.account_id IS NOT NULL AND v_new_amt <> 0 THEN
        PERFORM public.apply_account_balance_delta(
          NEW.account_id, -v_new_amt, 'expenses', NEW.id, 'UPDATE', COALESCE(NEW.description, 'Despesa')
        );
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN NULL;
END;
$$;

CREATE TRIGGER trg_volante_expenses_balance
  AFTER INSERT OR UPDATE OR DELETE ON public.expenses
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_expenses_balance();

-- 7. Trigger unificado para `appointments` (INSERT / UPDATE / DELETE, incluindo split payment)
CREATE OR REPLACE FUNCTION public.trg_fn_appointments_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_old_acc1 uuid := NULL;
  v_old_amt1 numeric := 0;
  v_old_acc2 uuid := NULL;
  v_old_amt2 numeric := 0;

  v_new_acc1 uuid := NULL;
  v_new_amt1 numeric := 0;
  v_new_acc2 uuid := NULL;
  v_new_amt2 numeric := 0;

  v_label text;
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    IF OLD.status = 'concluido' THEN
      v_old_acc1 := OLD.account_id;
      v_old_amt1 := COALESCE(OLD.net_amount, OLD.gross_amount, 0);
      IF COALESCE(OLD.is_split_payment, false) THEN
        v_old_acc2 := OLD.account_id_2;
        v_old_amt2 := COALESCE(OLD.net_amount_2, OLD.gross_amount_2, 0);
      END IF;
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NEW.status = 'concluido' THEN
      v_new_acc1 := NEW.account_id;
      v_new_amt1 := COALESCE(NEW.net_amount, NEW.gross_amount, 0);
      IF COALESCE(NEW.is_split_payment, false) THEN
        v_new_acc2 := NEW.account_id_2;
        v_new_amt2 := COALESCE(NEW.net_amount_2, NEW.gross_amount_2, 0);
      END IF;
    END IF;
  END IF;

  v_label := COALESCE(
    CASE WHEN TG_OP = 'DELETE' THEN OLD.vehicle_model ELSE NEW.vehicle_model END,
    'Atendimento'
  ) || ' - ' || COALESCE(
    CASE WHEN TG_OP = 'DELETE' THEN OLD.customer_name ELSE NEW.customer_name END,
    'Cliente'
  );

  -- Pagamento 1
  IF v_old_acc1 IS NOT DISTINCT FROM v_new_acc1 THEN
    IF v_new_acc1 IS NOT NULL AND (v_new_amt1 - v_old_amt1) <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        v_new_acc1, v_new_amt1 - v_old_amt1, 'appointments',
        COALESCE(NEW.id, OLD.id), TG_OP, v_label
      );
    END IF;
  ELSE
    IF v_old_acc1 IS NOT NULL AND v_old_amt1 <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        v_old_acc1, -v_old_amt1, 'appointments',
        COALESCE(NEW.id, OLD.id), TG_OP, 'Estorno: ' || v_label
      );
    END IF;
    IF v_new_acc1 IS NOT NULL AND v_new_amt1 <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        v_new_acc1, v_new_amt1, 'appointments',
        COALESCE(NEW.id, OLD.id), TG_OP, v_label
      );
    END IF;
  END IF;

  -- Pagamento 2 (Split)
  IF v_old_acc2 IS NOT DISTINCT FROM v_new_acc2 THEN
    IF v_new_acc2 IS NOT NULL AND (v_new_amt2 - v_old_amt2) <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        v_new_acc2, v_new_amt2 - v_old_amt2, 'appointments',
        COALESCE(NEW.id, OLD.id), TG_OP, v_label || ' (Pagto 2)'
      );
    END IF;
  ELSE
    IF v_old_acc2 IS NOT NULL AND v_old_amt2 <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        v_old_acc2, -v_old_amt2, 'appointments',
        COALESCE(NEW.id, OLD.id), TG_OP, 'Estorno: ' || v_label || ' (Pagto 2)'
      );
    END IF;
    IF v_new_acc2 IS NOT NULL AND v_new_amt2 <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        v_new_acc2, v_new_amt2, 'appointments',
        COALESCE(NEW.id, OLD.id), TG_OP, v_label || ' (Pagto 2)'
      );
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_volante_appointments_balance
  AFTER INSERT OR UPDATE OR DELETE ON public.appointments
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_appointments_balance();

-- 8. Trigger unificado para `transfers` (INSERT / UPDATE / DELETE)
CREATE OR REPLACE FUNCTION public.trg_fn_transfers_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    IF OLD.from_account_id IS NOT NULL AND COALESCE(OLD.amount, 0) <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        OLD.from_account_id, OLD.amount, 'transfers', OLD.id, 'TRANSFER_REVERT',
        'Estorno transf.: ' || COALESCE(OLD.description, 'Transferência Interna')
      );
    END IF;
    IF OLD.to_account_id IS NOT NULL AND COALESCE(OLD.amount, 0) <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        OLD.to_account_id, -OLD.amount, 'transfers', OLD.id, 'TRANSFER_REVERT',
        'Estorno transf.: ' || COALESCE(OLD.description, 'Transferência Interna')
      );
    END IF;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NEW.from_account_id IS NOT NULL AND COALESCE(NEW.amount, 0) <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        NEW.from_account_id, -NEW.amount, 'transfers', NEW.id, 'TRANSFER_OUT',
        COALESCE(NEW.description, 'Transferência Interna')
      );
    END IF;
    IF NEW.to_account_id IS NOT NULL AND COALESCE(NEW.amount, 0) <> 0 THEN
      PERFORM public.apply_account_balance_delta(
        NEW.to_account_id, NEW.amount, 'transfers', NEW.id, 'TRANSFER_IN',
        COALESCE(NEW.description, 'Transferência Interna')
      );
    END IF;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$;

CREATE TRIGGER trg_volante_transfers_balance
  AFTER INSERT OR UPDATE OR DELETE ON public.transfers
  FOR EACH ROW
  EXECUTE FUNCTION public.trg_fn_transfers_balance();

-- 9. RPC para transferência interna em transação única
CREATE OR REPLACE FUNCTION public.perform_transfer(
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount numeric,
  p_date timestamptz DEFAULT now(),
  p_description text DEFAULT 'Transferência Interna'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_transfer_id uuid;
BEGIN
  IF p_from_account_id IS NULL OR p_to_account_id IS NULL THEN
    RAISE EXCEPTION 'Contas de origem e destino são obrigatórias.';
  END IF;

  IF p_from_account_id = p_to_account_id THEN
    RAISE EXCEPTION 'As contas de origem e destino não podem ser iguais.';
  END IF;

  IF COALESCE(p_amount, 0) <= 0 THEN
    RAISE EXCEPTION 'O valor da transferência deve ser maior que zero.';
  END IF;

  INSERT INTO public.transfers (from_account_id, to_account_id, amount, date, description)
  VALUES (p_from_account_id, p_to_account_id, p_amount, COALESCE(p_date, now()), COALESCE(NULLIF(p_description, ''), 'Transferência Interna'))
  RETURNING id INTO v_transfer_id;

  RETURN v_transfer_id;
END;
$$;

REVOKE ALL ON FUNCTION public.perform_transfer(uuid, uuid, numeric, timestamptz, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.perform_transfer(uuid, uuid, numeric, timestamptz, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.perform_transfer(uuid, uuid, numeric, timestamptz, text) TO service_role;

COMMIT;
