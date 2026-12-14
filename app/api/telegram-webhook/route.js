import { bloquearSemSegredo } from '../../utils/apiAuth';
import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function answerCallback(botToken, callbackQueryId, text, showAlert = false) {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/answerCallbackQuery`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        callback_query_id: callbackQueryId,
        text,
        show_alert: showAlert
      })
    });
  } catch (e) {
    console.error('Erro ao responder callback query:', e);
  }
}

async function editMessage(botToken, chatId, messageId, text) {
  try {
    await fetch(`https://api.telegram.org/bot${botToken}/editMessageText`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
        text,
        parse_mode: 'HTML',
        reply_markup: { inline_keyboard: [] } // Remove os botões para evitar clique duplo
      })
    });
  } catch (e) {
    console.error('Erro ao editar mensagem no Telegram:', e);
  }
}

export async function POST(request) {
  const bloqueio = bloquearSemSegredo(
    'TELEGRAM_WEBHOOK_SECRET',
    request.headers.get('x-telegram-bot-api-secret-token')
  );
  if (bloqueio) return bloqueio;

  try {
    const update = await request.json();
    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    if (!update.callback_query) {
      return NextResponse.json({ ok: true });
    }

    const { id: callbackQueryId, data, message, from } = update.callback_query;
    if (!data) return NextResponse.json({ ok: true });

    // Só aceita cliques vindos dos chats configurados
    const chats = [process.env.TELEGRAM_CHAT_ID, process.env.TELEGRAM_EXPENSE_CHAT_ID]
      .filter((c) => /^-?\d+$/.test(c || ''));
    if (chats.length && !chats.includes(String(message?.chat?.id))) {
      await answerCallback(botToken, callbackQueryId, 'Chat não autorizado.', true);
      return NextResponse.json({ ok: true });
    }

    const [action, expenseId] = data.split(':');
    const approverName = from.first_name ? `${from.first_name} ${from.last_name || ''}`.trim() : from.username || 'Administrador';

    if (action === 'approve_expense') {
      // 1. Busca a despesa no banco de dados
      const { data: exp, error: fetchErr } = await supabase
        .from('expenses')
        .select('*')
        .eq('id', expenseId)
        .single();

      if (fetchErr || !exp) {
        await answerCallback(botToken, callbackQueryId, '⚠️ Despesa não encontrada!', true);
        return NextResponse.json({ ok: true });
      }

      // Verifica se já foi aprovada
      const isPending = exp.status === 'pending' || exp.description?.startsWith('[PENDENTE:');
      if (!isPending) {
        await answerCallback(botToken, callbackQueryId, 'ℹ️ Esta saída já foi processada anteriormente.', true);
        return NextResponse.json({ ok: true });
      }

      // Extrai o valor real pendente e limpa a descrição
      const match = exp.description?.match(/\[PENDENTE: R\$ ([\d.]+)\] (.*)/);
      const parsedAmount = exp.requested_amount !== null && exp.requested_amount !== undefined
        ? Number(exp.requested_amount)
        : (match ? parseFloat(match[1]) : (exp.amount || 0));
      const cleanDesc = match ? match[2] : exp.description;

      // 2. Atualiza a despesa de forma atômica (garante que só aprova se ainda estiver pendente).
      // O trigger ON UPDATE no Supabase já debita (NEW.amount - OLD.amount) do saldo da conta automaticamente.
      const { data: updatedRows, error: updateErr } = await supabase
        .from('expenses')
        .update({
          amount: parsedAmount,
          description: cleanDesc,
          status: 'approved',
          approved_at: new Date().toISOString(),
          approved_by: approverName
        })
        .eq('id', expenseId)
        .eq('description', exp.description)
        .select('id');

      if (updateErr) {
        await answerCallback(botToken, callbackQueryId, '❌ Erro ao atualizar despesa: ' + updateErr.message, true);
        return NextResponse.json({ ok: true });
      }

      if (!updatedRows || updatedRows.length === 0) {
        await answerCallback(botToken, callbackQueryId, 'ℹ️ Esta saída já foi processada anteriormente.', true);
        return NextResponse.json({ ok: true });
      }

      // 4. Notifica quem clicou
      await answerCallback(botToken, callbackQueryId, `✅ Saída de R$ ${parsedAmount.toFixed(2)} APROVADA com sucesso!`, false);

      // 5. Atualiza a mensagem no grupo removendo os botões
      const originalText = message?.text || message?.caption || '';
      const nowStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
      const updatedText = originalText + `\n\n━━━━━━━━━━━━━━━━━━━━\n✅ <b>APROVADA</b> por <b>${approverName}</b>\n⏰ <b>Aprovado em:</b> ${nowStr}`;

      await editMessage(botToken, message.chat.id, message.message_id, updatedText);

    } else if (action === 'reject_expense') {
      // 1. Busca a despesa
      const { data: exp } = await supabase.from('expenses').select('*').eq('id', expenseId).single();

      if (exp && (exp.status === 'pending' || exp.description?.startsWith('[PENDENTE:'))) {
        const cleanDesc = (exp.description || '').replace(/\[PENDENTE: R\$ [\d.]+\] /, '');

        // Marca como recusada de forma atômica no banco
        const { data: rejectedRows } = await supabase
          .from('expenses')
          .update({
            description: `[RECUSADO] ${cleanDesc}`,
            status: 'rejected',
            approved_at: new Date().toISOString(),
            approved_by: approverName
          })
          .eq('id', expenseId)
          .eq('description', exp.description)
          .select('id');

        if (!rejectedRows || rejectedRows.length === 0) {
          await answerCallback(botToken, callbackQueryId, 'ℹ️ Esta solicitação já foi processada anteriormente.', true);
          return NextResponse.json({ ok: true });
        }

        await answerCallback(botToken, callbackQueryId, '❌ Solicitação de saída RECUSADA.', false);

        const originalText = message?.text || message?.caption || '';
        const nowStr = new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        const updatedText = originalText + `\n\n━━━━━━━━━━━━━━━━━━━━\n❌ <b>RECUSADA</b> por <b>${approverName}</b>\n⏰ <b>Recusado em:</b> ${nowStr}`;

        await editMessage(botToken, message.chat.id, message.message_id, updatedText);
      } else {
        await answerCallback(botToken, callbackQueryId, 'ℹ️ Esta solicitação já foi processada anteriormente.', true);
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error('Erro no Webhook do Telegram:', err);
    return NextResponse.json({ ok: false, error: err.message }, { status: 500 });
  }
}
