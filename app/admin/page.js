'use client';
import { useEffect, useState, useMemo, useCallback } from 'react';
import { createBrowserClient } from '@supabase/ssr';
import { useRouter } from 'next/navigation';
import {
    TrendingDown, Filter, Settings, Trash2, Banknote, Calendar,
    Star, Package, Plus, Save, Eye, X, PieChart as PieIcon,
    BarChart3, Users, LayoutDashboard, LogOut, Wallet,
    ArrowRightLeft, Pencil, TrendingUp, Smartphone, Trophy, ListTodo, Search, ChevronDown, ChevronLeft, ChevronRight,
    Maximize, Download, Target, MessageSquare, ThumbsUp, ThumbsDown, Send, BotMessageSquare, History
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell,
    PieChart, Pie, Legend, AreaChart, Area
} from 'recharts';

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ef4444', '#3b82f6'];

const CITIES_BY_REGION = {
    'setelagoas': [
        'Pedro Leopoldo', 'Sete Lagoas', 'Lagoa Santa', 'Paraopeba / Caetanópolis', 'Matozinhos', 'Ribeirão das Neves', 'Vespasiano', 'Curvelo'
    ],
    'divinopolis': [
        'Divinópolis', 'Itaúna', 'Formiga', 'Pará de Minas', 'Santo Antônio do Monte (Samonte)', 'Cláudio', 'Nova Serrana', 'Bom Despacho', 'Lagoa da Prata', 'Pitangui', 'Carmo do Cajuru', 'Oliveira', 'Itapecerica'
    ],
    'belo-horizonte': [
        'Belo Horizonte'
    ]
};

export default function AdminPage() {
    const router = useRouter();
    const supabase = createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );

    // Acesso ao painel do bot via API no SERVIDOR — a chave não vai mais ao navegador.
    const lerJson = async (res) => {
        const txt = await res.text();
        try { return JSON.parse(txt); }
        catch { throw new Error(res.ok ? 'Resposta inválida do servidor' : `HTTP ${res.status}`); }
    };
    const botAuthHeaders = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { router.push('/login'); throw new Error('Sessão expirada'); }
        return { Authorization: `Bearer ${session.access_token}` };
    };
    const botAction = async (payload) => {
        const res = await fetch('/api/admin/bot', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...(await botAuthHeaders()) },
            body: JSON.stringify(payload),
        });
        const j = await lerJson(res);
        if (!res.ok) throw new Error(j.error || 'Erro');
        return j;
    };
    // Devolve null em falha (NUNCA []), pra não sobrescrever dados com valor vazio.
    const botGet = async (recurso) => {
        try {
            const res = await fetch(`/api/admin/bot?recurso=${recurso}`, { headers: await botAuthHeaders() });
            const j = await lerJson(res);
            if (!res.ok) throw new Error(j.error || 'Erro ao carregar');
            return Array.isArray(j.data) ? j.data : [];
        } catch (e) { toast.error('Erro ao carregar dados do bot: ' + e.message); return null; }
    };

    const [activeTab, setActiveTab] = useState('dashboard');
    const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
    const [atendimentosTab, setAtendimentosTab] = useState('realizados');
    const [regions, setRegions] = useState([]);
    const [selectedRegion, setSelectedRegion] = useState('all');
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
    const [loading, setLoading] = useState(true);

    // Dados
    const [appointments, setAppointments] = useState([]);
    const [monthlyAppointments, setMonthlyAppointments] = useState([]);
    const [futureAppointments, setFutureAppointments] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [accounts, setAccounts] = useState([]);
    const [transfers, setTransfers] = useState([]);
    const [rates, setRates] = useState([]);
    const [inventory, setInventory] = useState([]);
    const [installers, setInstallers] = useState([]);
    const [categories, setCategories] = useState([]);
    const [globalGoals, setGlobalGoals] = useState([]);

    // Filtros Atendimentos
    const [atmSearchTerm, setAtmSearchTerm] = useState('');
    const [atmFilterRegion, setAtmFilterRegion] = useState('all');
    const [atmFilterCoating, setAtmFilterCoating] = useState('all');
    const [atmFilterPayment, setAtmFilterPayment] = useState('all');

    // Filtros Financeiro (Transações)
    const [finSearchTerm, setFinSearchTerm] = useState('');
    const [finFilterType, setFinFilterType] = useState('all');
    const [finFilterCategory, setFinFilterCategory] = useState('all');
    const [finFilterAccount, setFinFilterAccount] = useState('all');
    const [finFilterRegion, setFinFilterRegion] = useState('all');

    // Visibilidade dos Filtros (Toggles)
    const [showAtmFilters, setShowAtmFilters] = useState(false);
    const [showFinFilters, setShowFinFilters] = useState(false);

    // Modais e Forms
    const [showTransferModal, setShowTransferModal] = useState(false);
    const [transferData, setTransferData] = useState({ from: '', to: '', amount: '', date: new Date().toISOString().slice(0, 10) });
    const [showBalanceLogsModal, setShowBalanceLogsModal] = useState(false);
    const [balanceLogs, setBalanceLogs] = useState([]);
    const [balanceLogsLoading, setBalanceLogsLoading] = useState(false);
    const [balanceLogsAccountFilter, setBalanceLogsAccountFilter] = useState('all');
    const [editingItem, setEditingItem] = useState(null);
    const [showEditModal, setShowEditModal] = useState(false);
    const [modalType, setModalType] = useState('');
    const [selectedTransaction, setSelectedTransaction] = useState(null);

    // Forms de Criação
    const [showExpenseForm, setShowExpenseForm] = useState(false);
    const [newAccount, setNewAccount] = useState({ name: '', type: 'banco', initial_balance: 0, region_id: 'matriz' });
    const [newExpense, setNewExpense] = useState({ description: '', amount: '', category_id: '', account_id: '', region_id: selectedRegion === 'all' ? 'matriz' : selectedRegion, date: new Date().toISOString().slice(0, 10) });
    const [newCategory, setNewCategory] = useState('');
    const [newItem, setNewItem] = useState({ name: '', quantity: 0, min_threshold: 5 });
    const [showAddForm, setShowAddForm] = useState(false);

    // Edição Rápida
    const [editingRate, setEditingRate] = useState(null);
    const [isEditingInv, setIsEditingInv] = useState(null);
    const [isEditingNameInv, setIsEditingNameInv] = useState(null);
    const [editInvForm, setEditInvForm] = useState({});
    const [invSortOrder, setInvSortOrder] = useState('qty_desc');

    // Toggles Configurações
    const [showAccountsSettings, setShowAccountsSettings] = useState(false);
    const [showRatesSettings, setShowRatesSettings] = useState(false);
    const [showCategoriesSettings, setShowCategoriesSettings] = useState(false);
    const [ratesRegion, setRatesRegion] = useState('global');

    // Metas
    const [goalsMonth, setGoalsMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
    const [editingGoals, setEditingGoals] = useState({}); // { regionSlug: goalAmount }
    const [showGoalsSettings, setShowGoalsSettings] = useState(false);

    // Paginação e Filtros Expandidos
    const [atmItemsPerPage, setAtmItemsPerPage] = useState(10);
    const [atmCurrentPageRealizados, setAtmCurrentPageRealizados] = useState(1);
    const [atmCurrentPageFuturos, setAtmCurrentPageFuturos] = useState(1);
    const [atmSearchAllMonths, setAtmSearchAllMonths] = useState(false);

    const [finItemsPerPage, setFinItemsPerPage] = useState(10);
    const [finCurrentPage, setFinCurrentPage] = useState(1);

    const [equipeViewType, setEquipeViewType] = useState('mensal'); // 'semanal' ou 'mensal'
    const [equipeCurrentWeekDate, setEquipeCurrentWeekDate] = useState(new Date());
    const [selectedInstallerExtratoId, setSelectedInstallerExtratoId] = useState(null);
    const [expandedInstallerId, setExpandedInstallerId] = useState(null);
    const [extratoSearchQuery, setExtratoSearchQuery] = useState('');

    // Bot States
    const [activeBotTab, setActiveBotTab] = useState('script');
    const [botPhotoCaption, setBotPhotoCaption] = useState('');
    const [botScarcityText, setBotScarcityText] = useState('');
    const [botInfoText, setBotInfoText] = useState('');
    const [botClosingText, setBotClosingText] = useState('');
    const [botScriptReady, setBotScriptReady] = useState(false);
    const [botFaqs, setBotFaqs] = useState([]);
    const [botRegionais, setBotRegionais] = useState([]);
    const [botConversations, setBotConversations] = useState([]);
    const [botCalendarios, setBotCalendarios] = useState([]);
    const [agendaTexto, setAgendaTexto] = useState('');
    const [agendaSalvando, setAgendaSalvando] = useState(false);
    const [agendaResultado, setAgendaResultado] = useState('');
    const [chatHistory, setChatHistory] = useState([]);
    const [botTestForm, setBotTestForm] = useState({ city: 'Belo Horizonte', attendanceDate: 'Sexta-feira', message: '', contactName: 'Teste' });


    async function fetchGoalsForMonth(m) {
        const { data: currentGoals } = await supabase
            .from('regional_goals')
            .select('*')
            .eq('month', m);

        const goalsMap = {};
        const activeRegions = regions.filter(r => r.slug !== 'matriz');
        activeRegions.forEach(r => {
            goalsMap[r.slug] = 0;
        });

        if (currentGoals && currentGoals.length > 0) {
            currentGoals.forEach(g => {
                goalsMap[g.region_id] = g.goal_amount;
            });
            setEditingGoals(goalsMap);
        } else {
            const fallbackMap = { ...goalsMap };
            for (const r of activeRegions) {
                const { data: prevGoal } = await supabase
                    .from('regional_goals')
                    .select('goal_amount')
                    .eq('region_id', r.slug)
                    .lt('month', m)
                    .order('month', { ascending: false })
                    .limit(1);

                if (prevGoal && prevGoal.length > 0) {
                    fallbackMap[r.slug] = prevGoal[0].goal_amount;
                }
            }
            setEditingGoals(fallbackMap);
        }
    }

    async function handleSaveGoals(e) {
        e.preventDefault();
        const upsertData = Object.entries(editingGoals).map(([region_id, goal_amount]) => ({
            region_id,
            month: goalsMonth,
            goal_amount: Number(goal_amount) || 0
        }));

        const { error } = await supabase
            .from('regional_goals')
            .upsert(upsertData, { onConflict: 'region_id,month' });

        if (error) {
            toast.error('Erro ao salvar metas: ' + error.message);
        } else {
            toast.success('Metas salvas com sucesso para o mês ' + goalsMonth + '!');
            fetchGoalsForMonth(goalsMonth);
        }
    }

    async function loadRegions() {
        const { data } = await supabase.from('regions').select('*');
        if (data?.length) {
            if (!data.find(r => r.slug === 'matriz')) data.push({ slug: 'matriz', name: 'Matriz / Global' });
            setRegions(data);
        }
    }

    async function fetchData() {
        setLoading(true);
        const [ano, mes] = selectedMonth.split('-');
        
        let startRange = new Date(Number(ano), Number(mes) - 1, 1).toISOString();
        let endRange = new Date(Number(ano), Number(mes), 0, 23, 59, 59).toISOString();

        if (activeTab === 'equipe' && equipeViewType === 'semanal') {
            const current = new Date(equipeCurrentWeekDate);
            const day = current.getDay();
            const diff = current.getDate() - day + (day === 0 ? -6 : 1);
            const startW = new Date(current.setDate(diff));
            startW.setHours(0, 0, 0, 0);
            const endW = new Date(startW);
            endW.setDate(startW.getDate() + 6);
            endW.setHours(23, 59, 59, 999);
            startRange = startW.toISOString();
            endRange = endW.toISOString();
        } else if (activeTab === 'atendimentos' && atmSearchAllMonths) {
            startRange = null;
            endRange = null;
        }

        // 1. Contas (Carregue primeiro para usar no filtro das regionais)
        const { data: accsData } = await supabase.from('accounts').select('*').order('name');
        const accs = accsData || [];
        setAccounts(accs);

        // 2. Instalações e Agendamentos Futuros
        let appQuery = supabase.from('appointments').select('*');
        if (startRange && endRange) {
            appQuery = appQuery.gte('appointment_at', startRange).lte('appointment_at', endRange);
        }
        
        let futureAppQuery = supabase.from('appointments').select('*')
            .neq('status', 'concluido')
            .neq('status', 'cancelado')
            .order('appointment_at', { ascending: true });

        const { data: appsData } = await appQuery;
        const { data: futureAppsData } = await futureAppQuery;
        let apps = appsData || [];
        let futureApps = futureAppsData || [];

        if (activeTab === 'equipe' && equipeViewType === 'semanal') {
            const { data: mData } = await supabase.from('appointments').select('*').gte('appointment_at', new Date(Number(ano), Number(mes) - 1, 1).toISOString()).lte('appointment_at', new Date(Number(ano), Number(mes), 0, 23, 59, 59).toISOString()).eq('status', 'concluido');
            setMonthlyAppointments(mData || []);
        } else {
            setMonthlyAppointments(apps.filter(a => a.status === 'concluido'));
        }

        // 3. Despesas e Transferências
        let expQuery = supabase.from('expenses').select('*, expense_categories(name)');
        let transQuery = supabase.from('transfers').select('*');
        if (startRange && endRange) {
            expQuery = expQuery.gte('date', startRange).lte('date', endRange);
            transQuery = transQuery.gte('date', startRange).lte('date', endRange);
        }
        const { data: expsData } = await expQuery;
        const { data: transData } = await transQuery;
        let exps = expsData || [];
        let trans = transData || [];

        if (selectedRegion !== 'all') {
            apps = apps.filter(a => (a.region_id || 'divinopolis') === selectedRegion);
            futureApps = futureApps.filter(a => (a.region_id || 'divinopolis') === selectedRegion);
            exps = exps.filter(e => (e.region_id || 'divinopolis') === selectedRegion);
            trans = trans.filter(t => {
                const fAcc = accs.find(a => a.id === t.from_account_id);
                const tAcc = accs.find(a => a.id === t.to_account_id);
                return (fAcc?.region_id || 'divinopolis') === selectedRegion || (tAcc?.region_id || 'divinopolis') === selectedRegion;
            });
        }

        setAppointments(apps.filter(a => a.status === 'concluido'));
        setFutureAppointments(futureApps);
        setExpenses(exps);
        setTransfers(trans);

        // 4. Estoque
        let invQuery = supabase.from('inventory').select('*').order('name');
        if (selectedRegion !== 'all') invQuery = invQuery.eq('region_id', selectedRegion);
        const { data: inv } = await invQuery;
        setInventory(inv || []);

        // 5. Outros
        const { data: profs } = await supabase.from('profiles').select('*');
        setInstallers(profs || []);
        const { data: cats } = await supabase.from('expense_categories').select('*').order('name');
        setCategories(cats || []);
        const { data: rt } = await supabase.from('payment_rates').select('*').order('installments');
        setRates(rt || []);

        const { data: gData } = await supabase.from('regional_goals').select('*').eq('month', selectedMonth);
        let finalGoals = gData ? [...gData] : [];
        const activeRegions = (regions || []).filter(r => r.slug !== 'matriz');
        for (const r of activeRegions) {
            if (!finalGoals.find(g => g.region_id === r.slug)) {
                const { data: prevGoal } = await supabase
                    .from('regional_goals')
                    .select('*')
                    .eq('region_id', r.slug)
                    .lt('month', selectedMonth)
                    .order('month', { ascending: false })
                    .limit(1);
                if (prevGoal && prevGoal.length > 0) {
                    finalGoals.push(prevGoal[0]);
                }
            }
        }
        setGlobalGoals(finalGoals);

        setLoading(false);
    }

    async function fetchBotData() {
        if (activeBotTab === 'script') {
            const data = await botGet('config');
            if (Array.isArray(data)) {
                setBotPhotoCaption(data.find(d => d.key === 'photo_caption')?.value || '');
                setBotScarcityText(data.find(d => d.key === 'scarcity_text')?.value || '');
                setBotInfoText(data.find(d => d.key === 'info_text')?.value || '');
                setBotClosingText(data.find(d => d.key === 'closing_text')?.value || '');
                setBotScriptReady(true);
            } else {
                setBotScriptReady(false); // não deixa salvar por cima com campos vazios
            }
        } else if (activeBotTab === 'faq') {
            const data = await botGet('faqs');
            if (Array.isArray(data)) setBotFaqs(data);
        } else if (activeBotTab === 'regionais') {
            const data = await botGet('regionais');
            if (Array.isArray(data)) setBotRegionais(data);
        } else if (activeBotTab === 'agenda') {
            const data = await botGet('calendarios');
            if (Array.isArray(data)) setBotCalendarios(data);
        } else if (activeBotTab === 'conversas') {
            const data = await botGet('conversas');
            if (!Array.isArray(data)) return;
            const grouped = {};
            (data || []).forEach(msg => {
                if (!grouped[msg.contact_id]) grouped[msg.contact_id] = [];
                grouped[msg.contact_id].push(msg);
            });
            const groupedArr = Object.entries(grouped).map(([id, msgs]) => ({
                contact_id: id,
                messages: msgs.reverse(),
                lastMessageAt: msgs[msgs.length - 1]?.created_at
            })).sort((a, b) => new Date(b.lastMessageAt) - new Date(a.lastMessageAt));
            setBotConversations(groupedArr);
        }
    }

    useEffect(() => { 
        const checkAuth = async () => {
            const { data: { session } } = await supabase.auth.getSession();
            if (!session) {
                router.push('/login');
            } else {
                loadRegions();
            }
        };
        checkAuth();
    }, [router, supabase.auth]);

    useEffect(() => { fetchData(); }, [selectedRegion, activeTab, selectedMonth, atmSearchAllMonths, equipeViewType, equipeCurrentWeekDate]);

    useEffect(() => {
        if (activeTab === 'configuracoes' && regions.length > 0) {
            fetchGoalsForMonth(goalsMonth);
        }
    }, [activeTab, goalsMonth, regions]);

    useEffect(() => {
        if (activeTab === 'bot') {
            fetchBotData();
        }
    }, [activeTab, activeBotTab]);

    async function handleSalvarAgenda() {
        if (!agendaTexto.trim()) return toast.error('Cole a agenda primeiro');
        setAgendaSalvando(true); setAgendaResultado('');
        try {
            const r = await botAction({ action: 'save_agenda', texto: agendaTexto });
            const ok = r.aplicados?.length || 0;
            const extra = [
                r.naoEncontrados?.length ? `⚠ ${r.naoEncontrados.length} cidade(s) não encontrada(s): ${r.naoEncontrados.join(' | ')}` : '',
                r.invalidas?.length ? `⚠ ${r.invalidas.length} linha(s) inválida(s): ${r.invalidas.join(' | ')}` : '',
            ].filter(Boolean).join(' · ');
            setAgendaResultado(`✓ ${ok} aplicada(s)${extra ? ' · ' + extra : ''}`);
            toast.success(`${ok} cidade(s) atualizada(s)`);
            const data = await botGet('calendarios');
            if (Array.isArray(data)) setBotCalendarios(data);
        } catch (e) { toast.error('Erro: ' + e.message); }
        finally { setAgendaSalvando(false); }
    }

    // Bot Handlers
    async function handleSaveBotScript() {
        const payload = [
            { key: 'photo_caption', value: botPhotoCaption },
            { key: 'scarcity_text', value: botScarcityText },
            { key: 'info_text', value: botInfoText },
            { key: 'closing_text', value: botClosingText }
        ];
        let error = null;
        try { await botAction({ action: 'save_config', payload }); } catch (e) { error = e; }
        if (error) toast.error('Erro ao salvar script: ' + error.message);
        else toast.success('Configurações do bot salvas!');
    }

    async function handleAddFaq(e) {
        e.preventDefault();
        const q = e.target.question.value;
        const a = e.target.answer.value;
        if (!q || !a) return toast.error('Preencha os dois campos');
        let error = null;
        try { await botAction({ action: 'add_faq', question: q, answer: a }); } catch (e) { error = e; }
        if (error) toast.error('Erro ao adicionar FAQ: ' + error.message);
        else { toast.success('FAQ adicionado!'); e.target.reset(); fetchBotData(); }
    }

    async function handleDeleteFaq(id) {
        if (!confirm('Excluir pergunta frequente?')) return;
        let error = null;
        try { await botAction({ action: 'delete_faq', id }); } catch (e) { error = e; }
        if (error) toast.error('Erro ao excluir FAQ: ' + error.message);
        if (!error) fetchBotData();
    }

    async function handleAddRegional(e) {
        e.preventDefault();
        const city = e.target.city.value;
        const date = e.target.date.value;
        const region = e.target.region.value;
        if (!city || !date || !region) return toast.error('Preencha todos os campos');
        let error = null;
        try { await botAction({ action: 'add_regional', city, attendanceDate: date, region }); } catch (e) { error = e; }
        if (error) toast.error('Erro ao adicionar Regional: ' + error.message);
        else { toast.success('Regional adicionada!'); e.target.reset(); fetchBotData(); }
    }

    async function handleDeleteRegional(id) {
        if (!confirm('Excluir cidade?')) return;
        let error = null;
        try { await botAction({ action: 'delete_regional', id }); } catch (e) { error = e; }
        if (error) toast.error('Erro ao excluir Regional: ' + error.message);
        if (!error) fetchBotData();
    }

    async function handleTestChat(e) {
        e.preventDefault();
        if (!botTestForm.message) return;
        const userMsg = { role: 'user', content: botTestForm.message };
        const currentHistory = [...chatHistory, userMsg];
        setChatHistory(currentHistory);
        setBotTestForm(prev => ({ ...prev, message: '' }));
        try {
            const res = await fetch('/api/bot-proxy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(await botAuthHeaders()) },
                body: JSON.stringify({
                    message: userMsg.content,
                    contactName: botTestForm.contactName,
                    city: botTestForm.city,
                    attendanceDate: botTestForm.attendanceDate,
                    history: currentHistory.slice(0, -1).map(h => ({ role: h.role, content: h.content }))
                })
            });
            const data = await res.json();
            if (data.action) {
                if (data.action.type === 'reply_with_photos') {
                    setChatHistory(prev => [...prev, { role: 'assistant', content: data.action.text || '' }]);
                    if (data.action.photos && data.action.photos.length > 0) {
                        setChatHistory(prev => [...prev, { role: 'assistant', content: '[fotos enviadas]', photos: data.action.photos }]);
                    }
                    if (data.action.scarcityText) {
                        setTimeout(() => {
                            setChatHistory(prev => [...prev, { role: 'assistant', content: data.action.scarcityText }]);
                        }, 2000);
                    }
                    if (data.action.infoText) {
                        setTimeout(() => {
                            setChatHistory(prev => [...prev, { role: 'assistant', content: data.action.infoText }]);
                        }, 3000);
                    }
                } else {
                    let botText = data.action.text || '';
                    if (data.action.type === 'handoff') botText = `[ESCALOU] ${data.action.reason} - ${data.action.summary}`;
                    const botMsg = { role: 'assistant', content: botText };
                    setChatHistory(prev => [...prev, botMsg]);
                    if (data.action.photos && data.action.photos.length > 0) {
                         setChatHistory(prev => [...prev, { role: 'assistant', content: '[fotos enviadas]', photos: data.action.photos }]);
                    }
                }
            } else if (data.error) {
                toast.error('Erro do Bot: ' + data.error);
            }
        } catch (err) {
            toast.error('Erro ao conectar ao proxy do bot: ' + err.message);
        }
    }

    async function handleRateConversation(msgId, rating) {
        let error = null;
        try { await botAction({ action: 'rate_conversation', id: msgId, rating }); } catch (e) { error = e; }
        if (error) toast.error('Erro ao avaliar');
        else fetchBotData();
    }

    // --- CRUD ---
    async function handleApproveExpense(expenseId, amount, newDesc) {
        if (!confirm('Aprovar esta saída e debitar do caixa?')) return;
        // O trigger `trg_volante_expenses_balance` no Supabase já debita automaticamente e registra no histórico de saldo.
        const { data: updatedRows, error } = await supabase.from('expenses').update({
            amount: amount,
            description: newDesc,
            status: 'approved',
            approved_at: new Date().toISOString(),
            approved_by: 'Admin Painel'
        }).eq('id', expenseId).or('status.eq.pending,description.like.[PENDENTE:%').select('id');

        if (!error && updatedRows?.length > 0) {
            fetchData();
            toast.success('Despesa aprovada!');
        } else if (!error) {
            fetchData();
            toast.error('Esta despesa já foi processada anteriormente.');
        } else {
            toast.error('Erro ao aprovar: ' + error.message);
        }
    }

    async function handleDelete(table, id) {
        if (!confirm('Tem certeza absoluta? Essa ação ajustará o saldo automaticamente.')) return;
        const { error } = await supabase.from(table).delete().eq('id', id);
        if (error) toast.error('Erro ao excluir: ' + error.message);
        else fetchData();
    }

    function openEditModal(type, item) {
        setModalType(type);
        setEditingItem({ ...item });
        setShowEditModal(true);
    }

    async function handleSaveEdit() {
        let table = '';
        if (modalType === 'appointment') table = 'appointments';
        if (modalType === 'expense') table = 'expenses';
        if (modalType === 'installer') table = 'profiles';
        if (modalType === 'account') table = 'accounts';

        const payload = { ...editingItem };

        if (modalType === 'appointment') {
            const originalAppointment = appointments.find(a => a.id === payload.id) || futureAppointments.find(a => a.id === payload.id) || {};

            // 0. Handle Inventory adjustment if coating changed on a completed appointment
            const oldId = String(originalAppointment.material_used_id || '').trim();
            const newId = String(payload.material_used_id || '').trim();
            
            if (originalAppointment.status === 'concluido' && newId !== oldId) {
                // Restore old material
                if (originalAppointment.material_used_id) {
                    const { data: oldMat } = await supabase.from('inventory').select('quantity').eq('id', originalAppointment.material_used_id).single();
                    if (oldMat) {
                        await supabase.from('inventory').update({ quantity: (oldMat.quantity || 0) + 1 }).eq('id', originalAppointment.material_used_id);
                    }
                }
                // Consume new material
                if (payload.material_used_id) {
                    const { data: newMat } = await supabase.from('inventory').select('quantity').eq('id', payload.material_used_id).single();
                    if (newMat) {
                        await supabase.from('inventory').update({ quantity: (newMat.quantity || 0) - 1 }).eq('id', payload.material_used_id);
                    }
                }
            }

            // 1. Handle Primary Payment Recalculation
            const gross1 = parseFloat(payload.gross_amount || 0);
            const currentGross1 = parseFloat(originalAppointment.gross_amount || 0);
            if (gross1 !== currentGross1) {
                let ratePercent = payload.payment_rate_snapshot || 0;
                if (ratePercent === 0 && currentGross1 > 0) ratePercent = 100 - ((parseFloat(payload.net_amount || 0) / currentGross1) * 100);
                payload.net_amount = Math.round((gross1 - (gross1 * (ratePercent / 100))) * 100) / 100;
            }
            if (payload._new_account_id) payload.account_id = payload._new_account_id;

            // 2. Handle Secondary Payment Recalculation
            if (payload.is_split_payment) {
                const gross2 = parseFloat(payload.gross_amount_2 || 0);
                const currentGross2 = parseFloat(originalAppointment.gross_amount_2 || 0);
                if (gross2 !== currentGross2) {
                    let ratePercent2 = payload.payment_rate_snapshot_2 || 0;
                    if (ratePercent2 === 0 && currentGross2 > 0) ratePercent2 = 100 - ((parseFloat(payload.net_amount_2 || 0) / currentGross2) * 100);
                    payload.net_amount_2 = Math.round((gross2 - (gross2 * (ratePercent2 / 100))) * 100) / 100;
                }
                if (payload._new_account_id_2) payload.account_id_2 = payload._new_account_id_2;
            } else {
                payload.payment_method_2 = null;
                payload.gross_amount_2 = null;
                payload.net_amount_2 = null;
                payload.account_id_2 = null;
            }

            // 3. Handle Commission Amount & User
            if (payload.commission_amount !== undefined && payload.commission_amount !== null && payload.commission_amount !== '') {
                payload.commission_amount = parseFloat(payload.commission_amount) || 0;
            } else {
                payload.commission_amount = 0;
            }
            if (payload.user_id === '') {
                payload.user_id = null;
            }
        }

        const fieldsToDelete = ['expense_categories', 'label', 'val', 'net_val', 'city', 'desc', 'email', 'account_name', 'account_region', 'is_primary', '_new_account_id', '_new_account_id_2'];
        if (modalType !== 'account') fieldsToDelete.push('type');
        if (table !== 'expenses') fieldsToDelete.push('date');
        if (payload.region_id === 'matriz') payload.region_id = null;
        fieldsToDelete.forEach(f => delete payload[f]);

        const { error } = await supabase.from(table).update(payload).eq('id', editingItem.id);
        if (error) toast.error('Erro: ' + error.message);
        else { 
            setShowEditModal(false); 
            fetchData(); 
            toast.success('Alterações salvas com sucesso!'); 
        }
    }

    // --- FINANCEIRO ---
    async function handleAddAccount(e) {
        e.preventDefault();
        const regionToSave = newAccount.region_id === 'matriz' ? null : newAccount.region_id;
        const { region_id, ...accountFields } = newAccount;
        const { error } = await supabase.from('accounts').insert([{ ...accountFields, region_id: regionToSave, balance: newAccount.initial_balance }]);
        if (!error) { setNewAccount({ name: '', type: 'banco', initial_balance: 0, region_id: 'matriz' }); fetchData(); toast.success('Conta criada!'); }
    }

    async function handleTransfer(e) {
        e.preventDefault();
        if (transferData.from === transferData.to) return toast.error('Contas iguais!');
        const amount = Number(transferData.amount);
        if (!amount || amount <= 0) return toast.error('Informe um valor maior que zero.');

        const { error } = await supabase.rpc('perform_transfer', {
            p_from_account_id: transferData.from,
            p_to_account_id: transferData.to,
            p_amount: amount,
            p_date: transferData.date ? transferData.date + 'T12:00:00Z' : new Date().toISOString(),
            p_description: 'Transferência Interna'
        });

        if (error) {
            toast.error('Erro na transferência: ' + error.message);
            return;
        }

        setShowTransferModal(false);
        fetchData();
        toast.success('Transferência realizada!');
    }

    async function handleAddExpense(e) {
        e.preventDefault();
        const expensePayload = {
            ...newExpense,
            amount: Number(newExpense.amount),
            status: 'approved',
            approved_at: new Date().toISOString(),
            approved_by: 'Admin Painel',
            date: newExpense.date ? newExpense.date + 'T12:00:00Z' : new Date().toISOString()
        };
        if (expensePayload.region_id === 'matriz') expensePayload.region_id = null;
        // O trigger `trg_volante_expenses_balance` atualiza o saldo e grava o histórico automaticamente.
        const { error } = await supabase.from('expenses').insert([expensePayload]);
        if (!error) {
            setNewExpense({ description: '', amount: '', category_id: '', account_id: '', region_id: selectedRegion === 'all' ? 'matriz' : selectedRegion, date: new Date().toISOString().slice(0, 10) });
            fetchData();
            toast.success('Despesa lançada!');
        } else { toast.error('Erro: ' + error.message); }
    }

    async function openBalanceLogsModal(accountId = 'all') {
        setBalanceLogsAccountFilter(accountId);
        setShowBalanceLogsModal(true);
        setBalanceLogsLoading(true);
        try {
            let query = supabase
                .from('account_balance_logs')
                .select('*')
                .order('created_at', { ascending: false })
                .limit(100);
            if (accountId !== 'all') query = query.eq('account_id', accountId);
            const { data, error } = await query;
            if (error) {
                toast.error('Execute o script SQL de auditoria no Supabase para habilitar o histórico de saldos.');
                setBalanceLogs([]);
            } else {
                setBalanceLogs(data || []);
            }
        } finally {
            setBalanceLogsLoading(false);
        }
    }

    async function handleAddCategory(e) { e.preventDefault(); await supabase.from('expense_categories').insert([{ name: newCategory }]); setNewCategory(''); fetchData(); }
    async function handleSetDefault(id) { await supabase.from('accounts').update({ is_default: false }).is('region_id', null); await supabase.from('accounts').update({ is_default: true }).eq('id', id); fetchData(); }
    async function handleUpdateRate(rate) {
        const { error } = await supabase.from('payment_rates').update({ rate_percent: Number(rate.rate_percent) }).eq('id', rate.id);
        if (error) {
            toast.error('Erro ao atualizar taxa: ' + error.message);
        } else {
            setEditingRate(null);
            fetchData();
        }
    }
    async function handleInitializeRates() {
        const defaultRates = rates.filter(r => !r.region_id);
        if (defaultRates.length === 0) {
            toast.error('Nenhuma taxa padrão cadastrada para copiar.');
            return;
        }
        const newRatesPayload = defaultRates.map(r => ({
            method: r.method,
            installments: r.installments,
            rate_percent: r.rate_percent,
            days_to_receive: r.days_to_receive,
            region_id: ratesRegion === 'global' ? null : ratesRegion
        }));
        const { error } = await supabase.from('payment_rates').insert(newRatesPayload);
        if (error) { toast.error('Erro ao inicializar taxas: ' + error.message); }
        else { toast.success('Taxas inicializadas com sucesso para a regional!'); fetchData(); }
    }
    async function handleAddInventory(e) { e.preventDefault(); const reg = selectedRegion === 'all' ? 'divinopolis' : selectedRegion; await supabase.from('inventory').insert([{ ...newItem, region_id: reg }]); setNewItem({ name: '', quantity: 0, min_threshold: 5 }); setShowAddForm(false); fetchData(); }
    async function handleUpdateInventory(id) { await supabase.from('inventory').update({ name: editInvForm.name, quantity: editInvForm.quantity, min_threshold: editInvForm.min_threshold }).eq('id', id); setIsEditingInv(null); setIsEditingNameInv(null); fetchData(); }
    async function handleLogout() { await supabase.auth.signOut(); router.push('/login'); }

    // --- CÁLCULOS BI ---
    const dashboardStats = useMemo(() => {
        const [ano, mes] = selectedMonth.split('-');
        const startOfMonth = new Date(Number(ano), Number(mes) - 1, 1).toISOString();
        const endOfMonth = new Date(Number(ano), Number(mes), 0, 23, 59, 59).toISOString();
        const appsMonth = appointments.filter(a => a.appointment_at >= startOfMonth && a.appointment_at <= endOfMonth);
        const expsMonth = expenses.filter(e => e.date >= startOfMonth && e.date <= endOfMonth);
        const futureAppsMonth = futureAppointments.filter(a => a.appointment_at >= startOfMonth && a.appointment_at <= endOfMonth);

        const totalGross = appsMonth.reduce((acc, curr) => acc + (Number(curr.gross_amount) || Number(curr.amount) || 0), 0);
        const totalNet = appsMonth.reduce((acc, curr) => acc + (Number(curr.net_amount) || Number(curr.amount) || 0), 0);
        const totalExpense = expsMonth.reduce((acc, curr) => acc + (Number(curr.amount) || 0), 0);
        const ticketMedio = appsMonth.length > 0 ? totalGross / appsMonth.length : 0;

        const incomeByMethod = {};
        appsMonth.forEach(a => { const m = a.payment_method || 'Não Definido'; incomeByMethod[m] = (incomeByMethod[m] || 0) + (Number(a.gross_amount) || 0); });
        const pieDataIncome = Object.keys(incomeByMethod).map(k => ({ name: k, value: incomeByMethod[k] }));

        const expByCat = {};
        expsMonth.forEach(e => { const n = e.expense_categories?.name || 'Outros'; expByCat[n] = (expByCat[n] || 0) + Number(e.amount); });
        const pieDataExpenses = Object.keys(expByCat).map(k => ({ name: k, value: expByCat[k] }));

        const rankingData = installers.map(inst => {
            const myApps = appsMonth.filter(a => a.user_id === inst.id);
            const total = myApps.reduce((acc, curr) => acc + (Number(curr.gross_amount) || 0), 0);
            return { name: inst.full_name?.split(' ')[0] || 'User', total, count: myApps.length };
        }).sort((a, b) => b.total - a.total);

        const daysInMonth = new Date(Number(selectedMonth.split('-')[0]), Number(selectedMonth.split('-')[1]), 0).getDate();
        const cashFlowData = Array.from({ length: daysInMonth }, (_, i) => {
            const d = i + 1;
            const income = appsMonth.filter(a => new Date(a.completed_at).getDate() === d).reduce((acc, c) => acc + (Number(c.net_amount) || 0), 0);
            const expense = expsMonth.filter(e => new Date(e.date).getDate() === d).reduce((acc, c) => acc + (Number(c.amount) || 0), 0);
            return { day: d, entrada: income, saida: expense };
        });

        const coatByCat = {};
        appsMonth.forEach(a => {
            const matName = inventory.find(i => i.id === a.material_used_id)?.name || 'Outro / Avulso';
            coatByCat[matName] = (coatByCat[matName] || 0) + 1;
        });
        const pieDataCoatings = Object.keys(coatByCat).map(k => ({ name: k, value: coatByCat[k] })).sort((a, b) => b.value - a.value);

        const cityByCount = {};
        appsMonth.forEach(a => {
            const cityName = a.calendar_name || 'Não informada';
            cityByCount[cityName] = (cityByCount[cityName] || 0) + 1;
        });
        const pieDataCities = Object.keys(cityByCount).map(k => ({ name: k, value: cityByCount[k] })).sort((a, b) => b.value - a.value);

        const daysOfWeekCount = { 'Segunda': 0, 'Terça': 0, 'Quarta': 0, 'Quinta': 0, 'Sexta': 0, 'Sábado': 0, 'Domingo': 0 };
        appsMonth.forEach(a => {
            if (a.completed_at) {
                const dayNum = new Date(a.completed_at).getDay();
                const daysMap = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
                daysOfWeekCount[daysMap[dayNum]]++;
            }
        });
        const barDataWeekDays = Object.keys(daysOfWeekCount).map(k => ({ name: k, value: daysOfWeekCount[k] }));

        const hojeStr = new Date().toLocaleDateString();
        const ontemDate = new Date(); ontemDate.setDate(ontemDate.getDate() - 1);
        const ontemStr = ontemDate.toLocaleDateString();

        return {
            totalGross, totalNet, totalExpense, profit: totalNet - totalExpense, ticketMedio,
            pieDataIncome, pieDataExpenses, rankingData, cashFlowData, pieDataCoatings,
            pieDataCities, barDataWeekDays,
            feitosMes: appsMonth.length,
            feitosHoje: appsMonth.filter(a => new Date(a.completed_at).toLocaleDateString() === hojeStr).length,
            feitosOntem: appsMonth.filter(a => new Date(a.completed_at).toLocaleDateString() === ontemStr).length,
            agendadosFuturo: futureAppsMonth.length
        };
    }, [appointments, expenses, installers, selectedMonth, futureAppointments, inventory]);

    const commissionReport = useMemo(() => {
        const appsToCount = (activeTab === 'equipe' && equipeViewType === 'semanal') ? monthlyAppointments : appointments;
        
        return installers.map(inst => {
            const myMonthlyApps = appsToCount.filter(a => a.user_id === inst.id).sort((a, b) => new Date(a.completed_at || a.appointment_at) - new Date(b.completed_at || b.appointment_at));
            const myPeriodApps = appointments.filter(a => a.user_id === inst.id);
            
            let total = 0;
            let bonusAmount = 0;
            let goalReached = false;
            
            const regionGoal = globalGoals.find(g => g.region_id === inst.region_id)?.goal_amount || 0;
            const extraRate = Number(inst.extra_commission_rate) || 0;

            const detailedAppointments = myPeriodApps
                .sort((a, b) => new Date(b.completed_at || b.appointment_at) - new Date(a.completed_at || a.appointment_at))
                .map(app => {
                    const baseComm = Number(app.commission_amount) || 0;
                    const indexInMonth = myMonthlyApps.findIndex(ma => ma.id === app.id);
                    const isBonus = indexInMonth >= 0 && regionGoal > 0 && (indexInMonth + 1) > regionGoal;
                    const bonusComm = isBonus ? extraRate : 0;
                    const finalComm = baseComm + bonusComm;

                    total += baseComm;
                    if (isBonus) bonusAmount += bonusComm;

                    return {
                        ...app,
                        baseCommission: baseComm,
                        isBonus,
                        bonusCommission: bonusComm,
                        finalCommission: finalComm
                    };
                });

            if (regionGoal > 0 && myMonthlyApps.length >= regionGoal) {
                goalReached = true;
            }
            
            total += bonusAmount;

            return {
                id: inst.id,
                name: inst.full_name || inst.name || inst.email,
                count: myPeriodApps.length,
                total: total,
                baseTotal: total - bonusAmount,
                region_id: inst.region_id,
                goalReached,
                bonusAmount,
                goal: regionGoal,
                extraRate,
                commissionRate: Number(inst.commission_rate) || 0,
                appointments: detailedAppointments
            };
        });
    }, [appointments, monthlyAppointments, installers, globalGoals, activeTab, equipeViewType]);

    const activeInstallerExtrato = useMemo(() => {
        if (!selectedInstallerExtratoId) return null;
        return commissionReport.find(r => r.id === selectedInstallerExtratoId) || null;
    }, [selectedInstallerExtratoId, commissionReport]);

    const displayAccounts = useMemo(() => {
        return accounts.filter(acc => selectedRegion === 'all' || acc.type === 'banco' || acc.region_id === selectedRegion);
    }, [accounts, selectedRegion]);

    const filteredAppointments = useMemo(() => {
        return appointments.filter(a => {
            const matName = inventory.find(i => i.id === a.material_used_id)?.name || 'Nenhum / Avulso';
            const matchesSearch = (a.customer_name || '').toLowerCase().includes(atmSearchTerm.toLowerCase()) || (a.vehicle_model || '').toLowerCase().includes(atmSearchTerm.toLowerCase());
            const matchesRegion = atmFilterRegion === 'all' || a.region_id === atmFilterRegion;
            const matchesCoating = atmFilterCoating === 'all' || a.material_used_id === atmFilterCoating || (atmFilterCoating === 'none' && !a.material_used_id);
            const matchesPayment = atmFilterPayment === 'all' || a.payment_method === atmFilterPayment || a.payment_method_2 === atmFilterPayment;
            return matchesSearch && matchesRegion && matchesCoating && matchesPayment;
        });
    }, [appointments, atmSearchTerm, atmFilterRegion, atmFilterCoating, atmFilterPayment, inventory]);

    const filteredFutureAppointments = useMemo(() => {
        return futureAppointments.filter(a => {
            const matchesSearch = (a.customer_name || '').toLowerCase().includes(atmSearchTerm.toLowerCase()) || (a.vehicle_model || '').toLowerCase().includes(atmSearchTerm.toLowerCase());
            const matchesRegion = atmFilterRegion === 'all' || a.region_id === atmFilterRegion;
            return matchesSearch && matchesRegion; // Future appointments don't have coatings/payments defined yet usually
        });
    }, [futureAppointments, atmSearchTerm, atmFilterRegion]);

    const paginatedAppointments = useMemo(() => {
        const startIndex = (atmCurrentPageRealizados - 1) * atmItemsPerPage;
        return filteredAppointments.sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at)).slice(startIndex, startIndex + atmItemsPerPage);
    }, [filteredAppointments, atmCurrentPageRealizados, atmItemsPerPage]);

    const paginatedFutureAppointments = useMemo(() => {
        const startIndex = (atmCurrentPageFuturos - 1) * atmItemsPerPage;
        return filteredFutureAppointments.slice(startIndex, startIndex + atmItemsPerPage);
    }, [filteredFutureAppointments, atmCurrentPageFuturos, atmItemsPerPage]);

    const filteredTransactions = useMemo(() => {
        return [
            ...appointments.flatMap(a => {
                const primaryAccount = accounts.find(acc => acc.id === a.account_id);
                const primary = {
                    ...a,
                    type: 'in',
                    date: a.completed_at,
                    val: a.gross_amount,
                    net_val: a.net_amount,
                    city: a.calendar_name,
                    label: `${a.vehicle_model} - ${a.customer_name}`,
                    account_name: primaryAccount?.name || 'Conta Removida',
                    account_region: primaryAccount?.region_id,
                    is_primary: true
                };
                if (a.is_split_payment) {
                    const secondaryAccount = accounts.find(acc => acc.id === a.account_id_2);
                    const secondary = {
                        ...a,
                        type: 'in',
                        date: a.completed_at,
                        val: a.gross_amount_2,
                        net_val: a.net_amount_2,
                        payment_method: a.payment_method_2,
                        city: a.calendar_name,
                        label: `${a.vehicle_model} - ${a.customer_name} (Pagto 2)`,
                        account_name: secondaryAccount?.name || 'Conta Removida',
                        account_region: secondaryAccount?.region_id,
                        is_primary: false
                    };
                    return [primary, secondary];
                }
                return [primary];
            }),
            ...expenses.map(e => {
                const expAccount = accounts.find(acc => acc.id === e.account_id);
                return {
                    ...e,
                    type: 'out',
                    date: e.date,
                    val: e.amount,
                    net_val: e.amount,
                    city: '',
                    label: e.description,
                    account_name: expAccount?.name || 'Conta Excluída',
                    account_region: expAccount?.region_id
                };
            }),
            ...transfers.flatMap(t => {
                const fromAcc = accounts.find(acc => acc.id === t.from_account_id);
                const toAcc = accounts.find(acc => acc.id === t.to_account_id);
                return [
                    {
                        ...t, id: t.id + '_out', type: 'out', date: t.date, val: t.amount, net_val: t.amount, city: '',
                        label: t.description || 'Transferência Enviada', account_name: fromAcc?.name || 'Conta Excluída', account_region: fromAcc?.region_id
                    },
                    {
                        ...t, id: t.id + '_in', type: 'in', date: t.date, val: t.amount, net_val: t.amount, city: '',
                        label: t.description || 'Transferência Recebida', account_name: toAcc?.name || 'Conta Excluída', account_region: toAcc?.region_id
                    }
                ];
            })
        ].sort((a, b) => new Date(b.date) - new Date(a.date)).filter(t => {
            let matches = true;
            if (finFilterType !== 'all' && t.type !== finFilterType) matches = false;
            if (finFilterCategory !== 'all') {
                if (t.type === 'in') matches = false; // Receitas não tem categoria (por enquanto)
                else if (t.expense_categories?.name !== finFilterCategory) matches = false;
            }
            if (finFilterAccount !== 'all' && t.account_id !== finFilterAccount && t.account_id_2 !== finFilterAccount) matches = false;
            if (selectedRegion === 'all' && finFilterRegion !== 'all' && (t.account_region || t.region_id) !== finFilterRegion) matches = false;
            if (finSearchTerm) {
                const term = finSearchTerm.toLowerCase();
                const searchString = `${t.label} ${t.account_name} ${t.val}`.toLowerCase();
                if (!searchString.includes(term)) matches = false;
            }
            return matches;
        });
    }, [appointments, expenses, accounts, finFilterType, finFilterCategory, finFilterAccount, finFilterRegion, finSearchTerm, selectedRegion]);

    const paginatedTransactions = useMemo(() => {
        const startIndex = (finCurrentPage - 1) * finItemsPerPage;
        return filteredTransactions.slice(startIndex, startIndex + finItemsPerPage);
    }, [filteredTransactions, finCurrentPage, finItemsPerPage]);

    // Keyboard UX para Modais (Atendimentos e Financeiro)
    useEffect(() => {
        const handleKeyDown = (e) => {
            // Ignorar setas se o foco estiver em um input (para não atrapalhar digitação)
            if ((e.key.startsWith('Arrow')) && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'SELECT' || document.activeElement.tagName === 'TEXTAREA')) {
                return;
            }

            if (e.key === 'Escape') {
                if (showEditModal) { setShowEditModal(false); return; }
                if (selectedInstallerExtratoId) { setSelectedInstallerExtratoId(null); return; }
                if (selectedTransaction) { setSelectedTransaction(null); return; }
            }

            // --- Modal de Atendimentos (Visualização) ---
            if (selectedTransaction) {
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                    const sorted = [...filteredAppointments].sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at));
                    const idx = sorted.findIndex(a => a.id === selectedTransaction.id);
                    if (idx !== -1 && idx < sorted.length - 1) setSelectedTransaction(sorted[idx + 1]);
                }
                if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                    const sorted = [...filteredAppointments].sort((a, b) => new Date(b.completed_at) - new Date(a.completed_at));
                    const idx = sorted.findIndex(a => a.id === selectedTransaction.id);
                    if (idx > 0) setSelectedTransaction(sorted[idx - 1]);
                }
            }

            // --- Modal de Edição (Financeiro) ---
            if (showEditModal && editingItem && activeTab === 'financeiro') {
                if (e.key === 'Escape') {
                    setShowEditModal(false);
                    return;
                }
                if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                    const idx = paginatedTransactions.findIndex(a => a.id === editingItem.id && a.is_primary === editingItem.is_primary);
                    if (idx !== -1 && idx < paginatedTransactions.length - 1) {
                        const nextItem = paginatedTransactions[idx + 1];
                        openEditModal(nextItem.type === 'in' ? 'appointment' : 'expense', nextItem);
                    }
                }
                if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                    const idx = paginatedTransactions.findIndex(a => a.id === editingItem.id && a.is_primary === editingItem.is_primary);
                    if (idx > 0) {
                        const prevItem = paginatedTransactions[idx - 1];
                        openEditModal(prevItem.type === 'in' ? 'appointment' : 'expense', prevItem);
                    }
                }
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedTransaction, filteredAppointments, showEditModal, editingItem, activeTab, paginatedTransactions]);

    // --- COMPONENTE BOTTOM NAV (QUE FALTAVA!) ---
    const BottomNav = () => (
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-slate-900 border-t border-slate-800 z-50 px-6 py-2 flex justify-between items-center safe-area-bottom overflow-x-auto">
            {['dashboard', 'atendimentos', 'financeiro', 'equipe', 'estoque', 'meta', 'bot', 'configuracoes'].map(tab => (
                <button key={tab} onClick={() => { if (tab === 'meta') router.push('/admin/meta'); else setActiveTab(tab); }} className={`flex flex-col items-center gap-1 p-2 flex-shrink-0 ${activeTab === tab ? 'text-blue-500' : 'text-slate-500'}`}>
                    {tab === 'dashboard' ? <LayoutDashboard size={22} /> : tab === 'atendimentos' ? <ListTodo size={22} /> : tab === 'financeiro' ? <Banknote size={22} /> : tab === 'equipe' ? <Users size={22} /> : tab === 'estoque' ? <Package size={22} /> : tab === 'meta' ? <Target size={22} /> : tab === 'bot' ? <MessageSquare size={22} /> : <Settings size={22} />}
                </button>
            ))}
        </div>
    );

    return (
        <div className="min-h-screen bg-gray-50 font-sans text-slate-800 flex">
            <aside className={`hidden md:flex flex-col bg-slate-900 text-slate-300 h-screen fixed left-0 top-0 z-50 transition-all duration-300 ${isSidebarCollapsed ? 'w-20' : 'w-64'}`}>
                <div className="p-6 flex justify-center border-b border-slate-800">
                    {isSidebarCollapsed ? (
                        <img src="/icon-horizontal.png" alt="Logo" className="h-8 object-contain brightness-0 invert opacity-90 object-left" style={{ objectFit: 'cover', width: '32px' }} />
                    ) : (
                        <img src="/icon-horizontal.png" alt="Logo" className="h-10 object-contain brightness-0 invert opacity-90" />
                    )}
                </div>
                <nav className="flex-1 p-4 space-y-2 overflow-y-auto overflow-x-hidden">
                    {['dashboard', 'atendimentos', 'financeiro', 'equipe', 'estoque', 'meta', 'bot', 'configuracoes'].map(tab => (
                        <button key={tab} title={tab} onClick={() => { if (tab === 'meta') router.push('/admin/meta'); else setActiveTab(tab); }} className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-3 rounded-xl transition-all font-medium capitalize ${activeTab === tab ? 'bg-blue-600 text-white shadow-lg shadow-blue-900/50' : 'hover:bg-slate-800 hover:text-white'}`}>
                            {tab === 'dashboard' && <LayoutDashboard size={20} className="shrink-0" />}
                            {tab === 'atendimentos' && <ListTodo size={20} className="shrink-0" />}
                            {tab === 'financeiro' && <Banknote size={20} className="shrink-0" />}
                            {tab === 'equipe' && <Users size={20} className="shrink-0" />}
                            {tab === 'estoque' && <Package size={20} className="shrink-0" />}
                            {tab === 'meta' && <Target size={20} className="shrink-0" />}
                            {tab === 'bot' && <MessageSquare size={20} className="shrink-0" />}
                            {tab === 'configuracoes' && <Settings size={20} className="shrink-0" />}
                            {!isSidebarCollapsed && (
                                <span className="truncate">{tab === 'configuracoes' ? 'Configurações' : tab === 'meta' ? 'Meta Ads' : tab === 'bot' ? 'Bot' : tab}</span>
                            )}
                        </button>
                    ))}
                </nav>
                <div className="p-4 border-t border-slate-800 relative">
                    <button 
                        onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)} 
                        className="absolute -top-4 right-4 bg-slate-900 border border-slate-700 text-slate-400 hover:text-white rounded-full p-1 cursor-pointer transition-colors z-10 hover:scale-110"
                        title={isSidebarCollapsed ? "Expandir Menu" : "Recolher Menu"}
                    >
                        {isSidebarCollapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
                    </button>
                    <button title="Ver App" onClick={() => window.open('/?mode=preview', '_blank')} className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-3 rounded-xl hover:bg-slate-800 text-blue-400 transition-all font-medium mb-2`}>
                        <Smartphone size={20} className="shrink-0" />
                        {!isSidebarCollapsed && <span className="truncate">Ver App</span>}
                    </button>
                    <button title="Sair" onClick={handleLogout} className={`w-full flex items-center ${isSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-4'} py-3 rounded-xl hover:bg-red-900/30 text-red-400 transition-all font-medium`}>
                        <LogOut size={20} className="shrink-0" />
                        {!isSidebarCollapsed && <span className="truncate">Sair</span>}
                    </button>
                </div>
            </aside>

            <div className={`flex-1 flex flex-col h-screen overflow-hidden transition-all duration-300 ${isSidebarCollapsed ? 'md:ml-20' : 'md:ml-64'}`}>
                <div className="bg-slate-900 border-b border-slate-800 p-4 md:p-6 flex flex-col md:flex-row justify-between items-center gap-4 shadow-sm z-40 relative text-white">
                    <div className="w-full flex justify-between md:hidden items-center">
                        <img src="/icon-horizontal.png" alt="Logo" className="h-8 object-contain brightness-0 invert" />
                        <button onClick={() => window.location.href = '/?mode=preview'} className="bg-blue-600 p-2 rounded-lg text-white"><Eye size={20} /></button>
                    </div>
                    <div className="hidden md:block">
                        <h1 className="text-2xl font-bold text-white tracking-tight">Painel Administrativo</h1>
                        <p className="text-slate-400 text-sm">Visão Geral da Operação</p>
                    </div>
                    <div className="flex w-full md:w-auto gap-3">
                        <div className="flex-1 md:flex-none flex items-center gap-2 bg-slate-800 px-3 py-2 rounded-xl border border-slate-700">
                            <Calendar size={18} className="text-slate-400" />
                            <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="bg-transparent font-bold text-slate-200 outline-none cursor-pointer w-full filter invert-0" />
                        </div>
                        <div className="flex-1 md:flex-none flex items-center gap-2 bg-slate-800 px-3 py-2 rounded-xl border border-slate-700">
                            <Filter size={18} className="text-slate-400" />
                            <select value={selectedRegion} onChange={e => setSelectedRegion(e.target.value)} className="bg-transparent font-bold text-slate-200 outline-none cursor-pointer w-full uppercase">
                                <option value="all" className="text-black font-bold">🌐 Visão Global</option>
                                {regions.map(r => <option key={r.slug} value={r.slug} className="text-black">{r.name}</option>)}
                            </select>
                        </div>
                    </div>
                </div>

                <main className="flex-1 overflow-y-auto p-4 md:p-8 pb-24 md:pb-8 bg-gray-100">
                    {loading ? <div className="h-full min-h-[60vh] flex items-center justify-center"><img src="/3dgifmaker62652.gif" alt="Carregando..." className="w-48 h-48 object-contain" /></div> : (
                        <div className="max-w-7xl mx-auto animate-in fade-in space-y-6">
                            <AnimatePresence mode="wait">
                            {activeTab === 'dashboard' && (
                                <motion.div key="dashboard" initial="hidden" animate="show" exit="exit" variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.2, staggerChildren: 0.1 } }, exit: { opacity: 0, y: -10, transition: { duration: 0.2 } } }}>
                                    <motion.h3 variants={{ hidden: { opacity: 0, x: -20 }, show: { opacity: 1, x: 0 } }} className="font-bold text-slate-800 mb-4 flex items-center gap-2"><TrendingUp size={20} className="text-blue-600" /> Balanço Financeiro</motion.h3>
                                    <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { staggerChildren: 0.05 } } }} className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-white p-5 rounded-2xl border border-gray-100 flex flex-col justify-between h-full"><p className="text-slate-500 text-[10px] sm:text-xs font-bold uppercase mb-2">Faturamento Bruto</p><h3 className="text-xl sm:text-2xl font-bold text-slate-900 truncate" title={`R$ ${dashboardStats.totalGross.toFixed(2)}`}>R$ {dashboardStats.totalGross.toFixed(2)}</h3></motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-white p-5 rounded-2xl border border-gray-100 flex flex-col justify-between h-full"><p className="text-slate-500 text-[10px] sm:text-xs font-bold uppercase mb-2">Ticket Médio</p><h3 className="text-xl sm:text-2xl font-bold text-blue-600 truncate" title={`R$ ${dashboardStats.ticketMedio.toFixed(2)}`}>R$ {dashboardStats.ticketMedio.toFixed(2)}</h3></motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-white p-5 rounded-2xl border border-gray-100 flex flex-col justify-between h-full"><p className="text-slate-500 text-[10px] sm:text-xs font-bold uppercase mb-2">Despesas</p><h3 className="text-xl sm:text-2xl font-bold text-red-600 truncate" title={`R$ ${dashboardStats.totalExpense.toFixed(2)}`}>R$ {dashboardStats.totalExpense.toFixed(2)}</h3></motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-slate-900 p-5 rounded-2xl shadow-lg text-white flex flex-col justify-between h-full"><p className="text-slate-400 text-[10px] sm:text-xs font-bold uppercase mb-2">Lucro Líquido</p><h3 className="text-xl sm:text-2xl font-bold truncate" title={`R$ ${dashboardStats.profit.toFixed(2)}`}>R$ {dashboardStats.profit.toFixed(2)}</h3></motion.div>
                                    </motion.div>

                                    <motion.h3 variants={{ hidden: { opacity: 0, x: -20 }, show: { opacity: 1, x: 0 } }} className="font-bold text-slate-800 mt-8 mb-4 flex items-center gap-2"><ListTodo size={20} className="text-blue-600" /> Resumo de Atendimentos</motion.h3>
                                    <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0, transition: { staggerChildren: 0.05 } } }} className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-white p-4 rounded-xl border border-gray-100 flex flex-col justify-center items-center text-center"><p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-1">Feitos no Mês</p><p className="text-2xl font-bold text-slate-800">{dashboardStats.feitosMes}</p></motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-white p-4 rounded-xl border border-gray-100 flex flex-col justify-center items-center text-center"><p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-1">Feitos Ontem</p><p className="text-2xl font-bold text-slate-800">{dashboardStats.feitosOntem}</p></motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-blue-50 p-4 rounded-xl border border-blue-100 flex flex-col justify-center items-center text-center"><p className="text-blue-600 text-[10px] font-bold uppercase tracking-wider mb-1">Feitos Hoje</p><p className="text-2xl font-bold text-blue-700">{dashboardStats.feitosHoje}</p></motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring", stiffness: 300 } } }} className="bg-white p-4 rounded-xl border border-gray-100 flex flex-col justify-center items-center text-center"><p className="text-slate-500 text-[10px] font-bold uppercase tracking-wider mb-1">Agendados (Futuros)</p><p className="text-2xl font-bold text-slate-800">{dashboardStats.agendadosFuturo}</p></motion.div>
                                    </motion.div>

                                    <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 mt-8">
                                        <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2"><Banknote size={20} className="text-blue-600" /> Saldos em Conta</h3>
                                        <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
                                            {displayAccounts.map(acc => (
                                                <motion.div variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring" } } }} key={acc.id} className={`p-4 rounded-xl border ${acc.is_default ? 'bg-blue-50 border-blue-200 ring-1 ring-blue-300' : 'bg-gray-50 border-gray-200'}`}>
                                                    <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">{acc.type === 'banco' ? 'Global' : `Cx. ${acc.region_id}`}</p>
                                                    <p className="font-bold text-lg text-slate-900 truncate">{acc.name}</p>
                                                    <p className={`text-xl font-bold mt-1 ${Number(acc.balance) < 0 ? 'text-red-600' : 'text-slate-700'}`}>R$ {Number(acc.balance).toFixed(2)}</p>
                                                </motion.div>
                                            ))}
                                        </motion.div>
                                    </motion.div>

                                    <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-6">
                                        <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 lg:col-span-2 h-80">
                                            <h4 className="font-bold text-slate-700 mb-6 flex items-center gap-2 text-xs uppercase tracking-wide"><TrendingUp size={16} /> Fluxo de Caixa (Dia a Dia)</h4>
                                            <ResponsiveContainer width="100%" height="85%">
                                                <AreaChart data={dashboardStats.cashFlowData}>
                                                    <defs>
                                                        <linearGradient id="colorEntrada" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#10b981" stopOpacity={0.1} /><stop offset="95%" stopColor="#10b981" stopOpacity={0} /></linearGradient>
                                                        <linearGradient id="colorSaida" x1="0" y1="0" x2="0" y2="1"><stop offset="5%" stopColor="#ef4444" stopOpacity={0.1} /><stop offset="95%" stopColor="#ef4444" stopOpacity={0} /></linearGradient>
                                                    </defs>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="day" tick={{ fontSize: 10 }} axisLine={false} tickLine={false} />
                                                    <Tooltip />
                                                    <Area type="monotone" dataKey="entrada" stroke="#10b981" fillOpacity={1} fill="url(#colorEntrada)" strokeWidth={2} name="Entrada Líq." />
                                                    <Area type="monotone" dataKey="saida" stroke="#ef4444" fillOpacity={1} fill="url(#colorSaida)" strokeWidth={2} name="Saídas" />
                                                </AreaChart>
                                            </ResponsiveContainer>
                                        </motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-80">
                                            <h4 className="font-bold text-slate-700 mb-6 flex items-center gap-2 text-xs uppercase tracking-wide"><TrendingDown size={16} /> Despesas por Categoria</h4>
                                            <ResponsiveContainer width="100%" height="85%">
                                                <PieChart>
                                                    <Pie data={dashboardStats.pieDataExpenses} innerRadius={48} outerRadius={64} paddingAngle={5} dataKey="value">
                                                        {dashboardStats.pieDataExpenses.map((entry, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                                                    </Pie>
                                                    <Tooltip formatter={(value) => `R$ ${Number(value).toFixed(2)} (${dashboardStats.totalExpense ? ((value / dashboardStats.totalExpense) * 100).toFixed(1) : 0}%)`} />
                                                    <Legend verticalAlign="middle" align="right" layout="vertical" iconType="circle" />
                                                </PieChart>
                                            </ResponsiveContainer>
                                        </motion.div>
                                    </motion.div>

                                    <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-1 md:grid-cols-3 gap-6 items-start">
                                        <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-80">
                                            <h4 className="font-bold text-slate-700 mb-6 flex items-center gap-2 text-xs uppercase tracking-wide"><PieIcon size={16} /> Receita por Método</h4>
                                            <ResponsiveContainer width="100%" height="85%">
                                                <PieChart>
                                                    <Pie data={dashboardStats.pieDataIncome} innerRadius={48} outerRadius={64} paddingAngle={5} dataKey="value">
                                                        {dashboardStats.pieDataIncome.map((entry, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                                                    </Pie>
                                                    <Tooltip formatter={(value) => `R$ ${Number(value).toFixed(2)} (${dashboardStats.totalGross ? ((value / dashboardStats.totalGross) * 100).toFixed(1) : 0}%)`} />
                                                    <Legend verticalAlign="middle" align="right" layout="vertical" iconType="circle" />
                                                </PieChart>
                                            </ResponsiveContainer>
                                        </motion.div>

                                        <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-[600px] md:col-span-2">
                                            <h4 className="font-bold text-slate-700 mb-6 flex items-center gap-2 text-xs uppercase tracking-wide"><Package size={16} /> Comparativo de Revestimentos (Detalhado)</h4>
                                            <ResponsiveContainer width="100%" height="90%">
                                                <BarChart data={dashboardStats.pieDataCoatings} layout="vertical" margin={{ top: 0, right: 30, left: 0, bottom: 0 }}>
                                                    <XAxis type="number" hide />
                                                    <YAxis dataKey="name" type="category" width={110} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(value) => [`${value} (${dashboardStats.feitosMes ? ((value / dashboardStats.feitosMes) * 100).toFixed(1) : 0}%)`, 'Quantidade']} />
                                                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>
                                                        {dashboardStats.pieDataCoatings.map((entry, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </motion.div>
                                    </motion.div>

                                    <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6 items-start">
                                        <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-[400px]">
                                            <h4 className="font-bold text-slate-700 mb-6 flex items-center gap-2 text-xs uppercase tracking-wide"><PieIcon size={16} /> Atendimentos por Cidade</h4>
                                            <ResponsiveContainer width="100%" height="90%">
                                                <BarChart data={dashboardStats.pieDataCities} layout="vertical" margin={{ top: 0, right: 30, left: 0, bottom: 0 }}>
                                                    <XAxis type="number" hide />
                                                    <YAxis dataKey="name" type="category" width={100} tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(value) => [`${value} (${dashboardStats.feitosMes ? ((value / dashboardStats.feitosMes) * 100).toFixed(1) : 0}%)`, 'Atendimentos']} />
                                                    <Bar dataKey="value" radius={[0, 4, 4, 0]} barSize={24}>
                                                        {dashboardStats.pieDataCities.map((entry, index) => (<Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </motion.div>
                                        <motion.div variants={{ hidden: { opacity: 0, y: 15 }, show: { opacity: 1, y: 0 } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 h-[400px]">
                                            <h4 className="font-bold text-slate-700 mb-6 flex items-center gap-2 text-xs uppercase tracking-wide"><BarChart3 size={16} /> Atendimentos por Dia da Semana</h4>
                                            <ResponsiveContainer width="100%" height="90%">
                                                <BarChart data={dashboardStats.barDataWeekDays} margin={{ top: 0, right: 0, left: -20, bottom: 0 }}>
                                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                                                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <YAxis tick={{ fontSize: 10, fill: '#64748b' }} axisLine={false} tickLine={false} />
                                                    <Tooltip cursor={{ fill: '#f8fafc' }} formatter={(value) => [value, 'Atendimentos']} />
                                                    <Bar dataKey="value" radius={[4, 4, 0, 0]} barSize={32}>
                                                        {dashboardStats.barDataWeekDays.map((entry, index) => (<Cell key={`cell-${index}`} fill="#3b82f6" />))}
                                                    </Bar>
                                                </BarChart>
                                            </ResponsiveContainer>
                                        </motion.div>
                                    </motion.div>
                                </motion.div>
                            )}

                            {activeTab === 'atendimentos' && (
                                <motion.div key="atendimentos" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="space-y-6">
                                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                                        <div className="flex justify-between items-center mb-6">
                                            <h3 className="font-bold text-slate-800 flex items-center gap-2"><ListTodo size={20} className="text-blue-600" /> Atendimentos</h3>
                                        </div>

                                        {/* ATENDIMENTOS TABS E FILTROS */}
                                        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-gray-200 mb-6">
                                            <div className="flex">
                                                <button className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${atendimentosTab === 'realizados' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`} onClick={() => setAtendimentosTab('realizados')}> Realizados ({filteredAppointments.length}) </button>
                                                <button className={`pb-3 px-4 text-sm font-bold border-b-2 transition-colors ${atendimentosTab === 'futuros' ? 'border-blue-600 text-blue-600' : 'border-transparent text-slate-500 hover:text-slate-800'}`} onClick={() => setAtendimentosTab('futuros')}> Agendados ({filteredFutureAppointments.length}) </button>
                                            </div>
                                        </div>

                                        <div className="bg-slate-50 p-4 rounded-xl border border-gray-200 mb-6 flex flex-col gap-3">
                                            <div className="flex gap-2 w-full">
                                                <div className="relative flex-1">
                                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                                                    <input type="text" placeholder="Buscar Cliente ou Veículo..." value={atmSearchTerm} onChange={(e) => setAtmSearchTerm(e.target.value)} className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-slate-800 outline-none focus:border-blue-500" />
                                                </div>
                                                <button onClick={() => setAtmSearchAllMonths(!atmSearchAllMonths)} className={`p-2 rounded-lg border text-sm font-bold flex items-center gap-2 transition-colors ${atmSearchAllMonths ? 'bg-blue-600 border-blue-700 text-white' : 'bg-white border-gray-200 text-slate-600 hover:bg-slate-50'}`}>
                                                    Buscar Todos os Meses
                                                </button>
                                                <button onClick={() => setShowAtmFilters(!showAtmFilters)} className={`p-2 rounded-lg border flex items-center justify-center transition-colors ${showAtmFilters ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-200 text-slate-600 hover:bg-slate-50'}`}>
                                                    <Filter size={18} />
                                                </button>
                                            </div>
                                            {showAtmFilters && (
                                                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                                    <select value={atmFilterRegion} onChange={(e) => setAtmFilterRegion(e.target.value)} className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500">
                                                        <option value="all">Todas Regionais</option>
                                                        {regions.map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}
                                                    </select>
                                                    {atendimentosTab === 'realizados' && (
                                                        <>
                                                            <select value={atmFilterCoating} onChange={(e) => setAtmFilterCoating(e.target.value)} className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500">
                                                                <option value="all">Tipos de Revestimento</option>
                                                                <option value="none">Nenhum / Avulso</option>
                                                                {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                                                            </select>
                                                            <select value={atmFilterPayment} onChange={(e) => setAtmFilterPayment(e.target.value)} className="w-full p-2 bg-white border border-gray-200 rounded-lg text-sm text-slate-700 outline-none focus:border-blue-500">
                                                                <option value="all">Todas Formas Pagamento</option>
                                                                <option value="pix">PIX</option><option value="dinheiro">Dinheiro</option><option value="debito">Débito</option><option value="credito">Crédito</option>
                                                            </select>
                                                        </>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-8">
                                            {/* FUTUROS */}
                                            {atendimentosTab === 'futuros' && (
                                                <div>
                                                    <h4 className="text-slate-600 font-bold mb-4 uppercase text-xs tracking-wider">Agendamentos Futuros</h4>
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-sm text-left hidden md:table">
                                                            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-gray-100">
                                                                <tr>
                                                                    <th className="p-4">Data/Hora</th>
                                                                    <th className="p-4">Cliente / Veículo</th>
                                                                    <th className="p-4">Cidade</th>
                                                                    <th className="p-4">Serviço / Valor</th>
                                                                    <th className="p-4">Local</th>
                                                                    <th className="p-4 text-center">Ações</th>
                                                                </tr>
                                                            </thead>
                                                            <motion.tbody initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="divide-y divide-gray-100">
                                                                {filteredFutureAppointments.length === 0 ? (
                                                                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">Nenhum agendamento encontrado para este filtro.</td></tr>
                                                                ) : paginatedFutureAppointments.map(a => (
                                                                    <motion.tr variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} key={a.id} className="hover:bg-slate-50 transition-colors">
                                                                        <td className="p-4 font-medium text-slate-700">
                                                                            {new Date(a.appointment_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} <br />
                                                                            <span className="text-xs text-slate-500">{new Date(a.appointment_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                        </td>
                                                                        <td className="p-4">
                                                                            <p className="font-bold text-slate-800">{a.customer_name}</p>
                                                                            <p className="text-xs text-slate-500">{a.vehicle_model} {a.vehicle_year && `(${a.vehicle_year})`}</p>
                                                                            {a.user_id && (() => {
                                                                                const inst = installers.find(i => i.id === a.user_id);
                                                                                return (
                                                                                    <span className="text-[10px] text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded-md mt-1 inline-flex items-center gap-1 border border-blue-100">
                                                                                        <Users size={10} />
                                                                                        {inst?.full_name?.split(' ')[0] || inst?.name || 'Instalador'}: R$ {Number(a.commission_amount || 0).toFixed(2)}
                                                                                    </span>
                                                                                );
                                                                            })()}
                                                                        </td>
                                                                        <td className="p-4 text-slate-600">
                                                                            {a.calendar_name || '-'}
                                                                        </td>
                                                                        <td className="p-4">
                                                                            <p className="text-slate-700">{a.service_type || 'Instalação'}</p>
                                                                            <p className="font-bold text-emerald-600 border border-emerald-100 bg-emerald-50 px-2 py-0.5 rounded inline-block mt-1">R$ {Number(a.gross_amount).toFixed(2)}</p>
                                                                        </td>
                                                                        <td className="p-4 capitalize text-slate-600">
                                                                            {a.region_id || 'N/A'}
                                                                        </td>
                                                                        <td className="p-4 text-center">
                                                                            <div className="flex justify-center gap-2">
                                                                                <button onClick={() => openEditModal('appointment', a)} className="p-1.5 text-blue-400 hover:bg-blue-50 rounded"><Pencil size={16} /></button>
                                                                                <button onClick={() => handleDelete('appointments', a.id)} className="p-1.5 text-red-400 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
                                                                            </div>
                                                                        </td>
                                                                    </motion.tr>
                                                                ))}
                                                            </motion.tbody>
                                                        </table>

                                                        {/* Mobile Cards para Atendimentos Futuros */}
                                                        <motion.div initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="md:hidden flex flex-col gap-4 mt-2">
                                                            {filteredFutureAppointments.length === 0 ? (
                                                                <div className="p-8 text-center text-slate-500 border border-slate-100 rounded-xl bg-slate-50">Nenhum atendimento agendado encontrado.</div>
                                                            ) : paginatedFutureAppointments.map(a => (
                                                                <motion.div variants={{ hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1 } }} key={`mob-fut-${a.id}`} className="bg-white p-3 rounded-xl shadow-md border border-slate-200 flex flex-col gap-2">
                                                                    <div className="flex justify-between items-start border-b border-slate-100 pb-2">
                                                                        <div>
                                                                            <p className="font-bold text-slate-800 leading-tight">{a.customer_name}</p>
                                                                            <p className="text-[11px] text-slate-500 capitalize">{a.vehicle_model}{a.vehicle_year ? ` (${a.vehicle_year})` : ''}</p>
                                                                        </div>
                                                                        <div className="text-right">
                                                                            <p className="font-medium text-slate-700 text-xs">{new Date(a.appointment_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</p>
                                                                            <p className="text-[10px] text-slate-500">{new Date(a.appointment_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                                        </div>
                                                                    </div>
                                                                    <div className="flex justify-between items-center text-xs mt-1 gap-3">
                                                                        <div className="flex-1 space-y-1 bg-slate-50 border border-slate-200 shadow-sm rounded-lg p-2">
                                                                            <div>
                                                                                <span className="text-[9px] uppercase text-slate-400 font-bold block">Cidade</span>
                                                                                <span className="text-slate-600 text-xs break-words leading-tight block">{a.calendar_name || '-'}</span>
                                                                            </div>
                                                                            <div className="flex justify-between font-medium text-slate-600 pt-1 border-t border-slate-200 mt-1">
                                                                                <span className="capitalize">Valor</span>
                                                                                <span className="text-emerald-600 font-bold">R$ {Number(a.gross_amount).toFixed(2)}</span>
                                                                            </div>
                                                                            {a.user_id && (() => {
                                                                                const inst = installers.find(i => i.id === a.user_id);
                                                                                return (
                                                                                    <div className="flex justify-between font-medium text-blue-700 pt-1 border-t border-slate-200 mt-1 text-[11px]">
                                                                                        <span className="truncate">{inst?.full_name || inst?.name || 'Instalador'}</span>
                                                                                        <span className="font-bold shrink-0">Comissão: R$ {Number(a.commission_amount || 0).toFixed(2)}</span>
                                                                                    </div>
                                                                                );
                                                                            })()}
                                                                        </div>
                                                                        <div className="flex shrink-0 gap-1 items-center">
                                                                            <button onClick={() => openEditModal('appointment', a)} className="p-2 text-blue-500 bg-white hover:bg-blue-50 rounded-lg border border-slate-200 shadow-sm"><Pencil size={14}/></button>
                                                                            <button onClick={() => handleDelete('appointments', a.id)} className="p-2 text-red-500 bg-white hover:bg-red-50 rounded-lg border border-slate-200 shadow-sm"><Trash2 size={14}/></button>
                                                                        </div>
                                                                    </div>
                                                                </motion.div>
                                                            ))}
                                                        </motion.div>
                                                    </div>
                                                    <div className="flex justify-between items-center mt-4">
                                                        <select value={atmItemsPerPage} onChange={(e) => { setAtmItemsPerPage(Number(e.target.value)); setAtmCurrentPageFuturos(1); setAtmCurrentPageRealizados(1); }} className="p-2 border border-gray-200 rounded-lg text-sm text-slate-600 outline-none">
                                                            <option value={10}>10 por página</option>
                                                            <option value={50}>50 por página</option>
                                                            <option value={100}>100 por página</option>
                                                        </select>
                                                        <div className="flex gap-2">
                                                            <button onClick={() => setAtmCurrentPageFuturos(p => Math.max(1, p - 1))} disabled={atmCurrentPageFuturos === 1} className="px-3 py-1 bg-slate-100 text-slate-600 rounded disabled:opacity-50">Anterior</button>
                                                            <span className="px-3 py-1 text-sm text-slate-600 font-medium">Página {atmCurrentPageFuturos} de {Math.ceil(filteredFutureAppointments.length / atmItemsPerPage) || 1}</span>
                                                            <button onClick={() => setAtmCurrentPageFuturos(p => p + 1)} disabled={atmCurrentPageFuturos >= Math.ceil(filteredFutureAppointments.length / atmItemsPerPage)} className="px-3 py-1 bg-slate-100 text-slate-600 rounded disabled:opacity-50">Próxima</button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}

                                            {/* REALIZADOS */}
                                            {atendimentosTab === 'realizados' && (
                                                <div>
                                                    <h4 className="text-slate-600 font-bold mb-4 uppercase text-xs tracking-wider">Atendimentos Realizados</h4>
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-sm text-left hidden md:table">
                                                            <thead className="bg-slate-50 text-slate-500 font-medium border-b border-gray-100">
                                                                <tr>
                                                                    <th className="p-4">Concluído Em</th>
                                                                    <th className="p-4">Cliente / Veículo</th>
                                                                    <th className="p-4">Cidade</th>
                                                                    <th className="p-4">Revestimento</th>
                                                                    <th className="p-4">Pagamento</th>
                                                                    <th className="p-4 text-center">Ações</th>
                                                                </tr>
                                                            </thead>
                                                            <motion.tbody initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="divide-y divide-gray-100">
                                                                {filteredAppointments.length === 0 ? (
                                                                    <tr><td colSpan="6" className="p-8 text-center text-slate-500">Nenhum atendimento realizado encontrado para este filtro.</td></tr>
                                                                ) : paginatedAppointments.map(a => (
                                                                    <motion.tr variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} key={a.id} className="hover:bg-slate-50 transition-colors">
                                                                        <td className="p-4 font-medium text-slate-700">
                                                                            {new Date(a.completed_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} <br />
                                                                            <span className="text-xs text-slate-500">{new Date(a.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                                                        </td>
                                                                        <td className="p-4">
                                                                            <p className="font-bold text-slate-800">{a.customer_name}</p>
                                                                            <p className="text-xs text-slate-500 capitalize">{a.vehicle_model} • {a.region_id}</p>
                                                                            {a.user_id && (() => {
                                                                                const inst = installers.find(i => i.id === a.user_id);
                                                                                return (
                                                                                    <span className="text-[10px] text-blue-700 font-semibold bg-blue-50 px-2 py-0.5 rounded-md mt-1 inline-flex items-center gap-1 border border-blue-100">
                                                                                        <Users size={10} />
                                                                                        {inst?.full_name?.split(' ')[0] || inst?.name || 'Instalador'}: R$ {Number(a.commission_amount || 0).toFixed(2)}
                                                                                    </span>
                                                                                );
                                                                            })()}
                                                                        </td>
                                                                        <td className="p-4 text-slate-600">
                                                                            {a.calendar_name || '-'}
                                                                        </td>
                                                                        <td className="p-4 text-slate-600">
                                                                            {inventory.find(i => i.id === a.material_used_id)?.name || '-'}
                                                                        </td>
                                                                        <td className="p-4">
                                                                            <div className="space-y-1">
                                                                                <div className="flex justify-between gap-4 text-xs bg-slate-100 p-1.5 rounded">
                                                                                    <span className="font-bold text-slate-600 capitalize">{a.payment_method}</span>
                                                                                    <span className="font-bold text-emerald-600">R$ {Number(a.gross_amount).toFixed(2)}</span>
                                                                                </div>
                                                                                {a.is_split_payment && (
                                                                                    <div className="flex justify-between gap-4 text-xs bg-slate-100 p-1.5 rounded">
                                                                                        <span className="font-bold text-slate-600 capitalize">{a.payment_method_2}</span>
                                                                                        <span className="font-bold text-emerald-600">R$ {Number(a.gross_amount_2).toFixed(2)}</span>
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        </td>
                                                                        <td className="p-4 text-center">
                                                                            <div className="flex justify-center gap-2">
                                                                                <button onClick={() => setSelectedTransaction(a)} className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded" title="Ver Detalhes/Foto"><Eye size={16} /></button>
                                                                                <button onClick={() => openEditModal('appointment', a)} className="p-1.5 text-blue-400 hover:bg-blue-50 rounded"><Pencil size={16} /></button>
                                                                                <button onClick={() => handleDelete('appointments', a.id)} className="p-1.5 text-red-400 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
                                                                            </div>
                                                                        </td>
                                                                    </motion.tr>
                                                                ))}
                                                            </motion.tbody>
                                                        </table>

                                                        {/* Mobile Cards para Atendimentos Realizados */}
                                                        <motion.div initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="md:hidden flex flex-col gap-4 mt-2">
                                                            {filteredAppointments.length === 0 ? (
                                                                <div className="p-8 text-center text-slate-500 border border-slate-100 rounded-xl bg-slate-50">Nenhum atendimento realizado encontrado para este filtro.</div>
                                                            ) : paginatedAppointments.map(a => (
                                                                <motion.div variants={{ hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1 } }} key={`mob-${a.id}`} className="bg-white p-3 rounded-xl shadow-md border border-slate-200 flex flex-col gap-2">
                                                                    <div className="flex justify-between items-start border-b border-slate-100 pb-2">
                                                                        <div>
                                                                            <p className="font-bold text-slate-800 leading-tight">{a.customer_name}</p>
                                                                            <p className="text-[11px] text-slate-500 capitalize">{a.vehicle_model}{a.vehicle_year ? ` (${a.vehicle_year})` : ''}</p>
                                                                        </div>
                                                                        <div className="text-right">
                                                                            <p className="font-medium text-slate-700 text-xs">{new Date(a.completed_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</p>
                                                                            <p className="text-[10px] text-slate-500">{new Date(a.completed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</p>
                                                                        </div>
                                                                    </div>
                                                                    <div className="grid grid-cols-2 gap-2">
                                                                        <div>
                                                                            <span className="text-[9px] uppercase text-slate-400 font-bold block">Cidade</span>
                                                                            <span className="text-slate-600 text-xs break-words leading-tight block">{a.calendar_name || '-'}</span>
                                                                        </div>
                                                                        <div>
                                                                            <span className="text-[9px] uppercase text-slate-400 font-bold block">Revestimento</span>
                                                                            <span className="text-slate-600 text-xs break-words leading-tight block">{inventory.find(i => i.id === a.material_used_id)?.name || '-'}</span>
                                                                        </div>
                                                                    </div>
                                                                    {a.user_id && (() => {
                                                                        const inst = installers.find(i => i.id === a.user_id);
                                                                        return (
                                                                            <div className="flex items-center justify-between bg-blue-50/70 border border-blue-100 rounded-lg px-2.5 py-1 text-[11px] text-blue-800">
                                                                                <span className="font-medium flex items-center gap-1">
                                                                                    <Users size={12} className="text-blue-500" />
                                                                                    {inst?.full_name || inst?.name || 'Instalador'}
                                                                                </span>
                                                                                <span className="font-bold">
                                                                                    Comissão: R$ {Number(a.commission_amount || 0).toFixed(2)}
                                                                                </span>
                                                                            </div>
                                                                        );
                                                                    })()}
                                                                    <div className="flex justify-between items-center text-xs mt-1 gap-3">
                                                                        <div className="flex-1 space-y-1 bg-slate-50 border border-slate-200 shadow-sm rounded-lg p-2">
                                                                            <div className="flex justify-between font-medium text-slate-600">
                                                                                <span className="capitalize">{a.payment_method}</span>
                                                                                <span className="text-emerald-600 font-bold">R$ {Number(a.gross_amount).toFixed(2)}</span>
                                                                            </div>
                                                                            {a.is_split_payment && (
                                                                                <div className="flex justify-between font-medium text-slate-600 border-t border-slate-200 pt-1 mt-1">
                                                                                    <span className="capitalize">{a.payment_method_2}</span>
                                                                                    <span className="text-emerald-600 font-bold">R$ {Number(a.gross_amount_2).toFixed(2)}</span>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                        <div className="flex shrink-0 gap-1 items-center">
                                                                            <button onClick={() => setSelectedTransaction(a)} className="p-2 text-slate-500 bg-white hover:bg-slate-100 rounded-lg border border-slate-200 shadow-sm"><Eye size={14}/></button>
                                                                            <button onClick={() => openEditModal('appointment', a)} className="p-2 text-blue-500 bg-white hover:bg-blue-50 rounded-lg border border-slate-200 shadow-sm"><Pencil size={14}/></button>
                                                                            <button onClick={() => handleDelete('appointments', a.id)} className="p-2 text-red-500 bg-white hover:bg-red-50 rounded-lg border border-slate-200 shadow-sm"><Trash2 size={14}/></button>
                                                                        </div>
                                                                    </div>
                                                                </motion.div>
                                                            ))}
                                                        </motion.div>
                                                    </div>
                                                    <div className="flex justify-between items-center mt-4">
                                                        <select value={atmItemsPerPage} onChange={(e) => { setAtmItemsPerPage(Number(e.target.value)); setAtmCurrentPageFuturos(1); setAtmCurrentPageRealizados(1); }} className="p-2 border border-gray-200 rounded-lg text-sm text-slate-600 outline-none">
                                                            <option value={10}>10 por página</option>
                                                            <option value={50}>50 por página</option>
                                                            <option value={100}>100 por página</option>
                                                        </select>
                                                        <div className="flex gap-2">
                                                            <button onClick={() => setAtmCurrentPageRealizados(p => Math.max(1, p - 1))} disabled={atmCurrentPageRealizados === 1} className="px-3 py-1 bg-slate-100 text-slate-600 rounded disabled:opacity-50">Anterior</button>
                                                            <span className="px-3 py-1 text-sm text-slate-600 font-medium">Página {atmCurrentPageRealizados} de {Math.ceil(filteredAppointments.length / atmItemsPerPage) || 1}</span>
                                                            <button onClick={() => setAtmCurrentPageRealizados(p => p + 1)} disabled={atmCurrentPageRealizados >= Math.ceil(filteredAppointments.length / atmItemsPerPage)} className="px-3 py-1 bg-slate-100 text-slate-600 rounded disabled:opacity-50">Próxima</button>
                                                        </div>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            {activeTab === 'financeiro' && (
                                <motion.div key="financeiro" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.2 }} className="space-y-6">
                                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                                        <div className="flex justify-between items-center mb-4">
                                            <h3 className="font-bold text-slate-800 flex items-center gap-2"><TrendingDown className="text-red-500" size={20} /> Nova Despesa</h3>
                                            <button onClick={() => setShowExpenseForm(!showExpenseForm)} className="text-xs bg-red-600 hover:bg-red-700 text-white px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors">{showExpenseForm ? 'FECHAR' : 'ADICIONAR DESPESA'}</button>
                                        </div>
                                        {showExpenseForm && (
                                            <form onSubmit={handleAddExpense} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end animate-in fade-in slide-in-from-top-2">
                                                <div className="md:col-span-2"><label className="text-xs font-bold text-slate-500 mb-1 block">Descrição</label><input className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl" required value={newExpense.description} onChange={e => setNewExpense({ ...newExpense, description: e.target.value })} /></div>
                                                <div><label className="text-xs font-bold text-slate-500 mb-1 block">Data</label><input type="date" className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl" required value={newExpense.date} onChange={e => setNewExpense({ ...newExpense, date: e.target.value })} /></div>
                                                <div><label className="text-xs font-bold text-slate-500 mb-1 block">Valor (R$)</label><input className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl" type="number" step="0.01" required value={newExpense.amount} onChange={e => setNewExpense({ ...newExpense, amount: e.target.value })} /></div>
                                                <div><label className="text-xs font-bold text-slate-500 mb-1 block">Categoria</label><select className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl" required value={newExpense.category_id} onChange={e => setNewExpense({ ...newExpense, category_id: e.target.value })}><option value="">...</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
                                                <div className="md:col-span-2"><label className="text-xs font-bold text-slate-500 mb-1 block">Região Destino</label><select className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl" required value={newExpense.region_id || (selectedRegion === 'all' ? 'matriz' : selectedRegion)} onChange={e => setNewExpense({ ...newExpense, region_id: e.target.value })}><option value="matriz">Matriz / Global</option>{regions.filter(r => r.slug !== 'matriz').map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}</select></div>
                                                <div className="md:col-span-2"><label className="text-xs font-bold text-slate-500 mb-1 block">Conta de Saída</label><select className="w-full p-3 bg-gray-50 border border-gray-200 rounded-xl" required value={newExpense.account_id} onChange={e => setNewExpense({ ...newExpense, account_id: e.target.value })}><option value="">Selecione a conta...</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div>
                                                <button className="w-full bg-red-600 text-white px-4 py-3 rounded-xl font-bold hover:bg-red-700">Lançar</button>
                                            </form>
                                        )}
                                    </div>
                                    <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                                        <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
                                            <h3 className="font-bold text-slate-800 flex items-center gap-2"><Banknote size={20} className="text-blue-600" /> Saldos</h3>
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => openBalanceLogsModal('all')} className="text-xs bg-blue-50 hover:bg-blue-100 text-blue-700 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors"><History size={14} /> Histórico de Saldos</button>
                                                <button onClick={() => setShowTransferModal(true)} className="text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 px-3 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors"><ArrowRightLeft size={14} /> Transferir</button>
                                            </div>
                                        </div>
                                        <motion.div initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">{displayAccounts.map(acc => (<motion.div onClick={() => openBalanceLogsModal(acc.id)} title="Clique para ver o histórico de saldo desta conta" variants={{ hidden: { opacity: 0, scale: 0.9 }, show: { opacity: 1, scale: 1, transition: { type: "spring" } } }} key={acc.id} className={`p-4 rounded-xl border cursor-pointer transition-all hover:shadow-md ${acc.is_default ? 'bg-blue-50 border-blue-200 ring-1 ring-blue-300' : 'bg-gray-50 border-gray-200'}`}><p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">{acc.type === 'banco' ? 'Global' : `Cx. ${acc.region_id || 'Regional'}`}</p><p className="font-bold text-sm sm:text-lg text-slate-900 truncate" title={acc.name}>{acc.name}</p><p className={`text-sm sm:text-xl font-bold mt-1 ${Number(acc.balance) < 0 ? 'text-red-600' : 'text-slate-700'}`}>R$ {Number(acc.balance).toFixed(2)}</p></motion.div>))}</motion.div>
                                    </div>
                                    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                                        <div className="p-4 border-b border-gray-100 bg-gray-50 flex flex-col gap-4">
                                            <div className="flex w-full gap-2">
                                                <div className="flex-1 relative">
                                                    <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                                    <input type="text" placeholder="Buscar nas transações..." className="w-full pl-10 pr-4 py-2 rounded-xl border border-gray-200 text-sm focus:ring-2 focus:ring-blue-500 outline-none" value={finSearchTerm} onChange={e => setFinSearchTerm(e.target.value)} />
                                                </div>
                                                <button onClick={() => setShowFinFilters(!showFinFilters)} className={`p-2 rounded-xl border flex items-center justify-center transition-colors ${showFinFilters ? 'bg-blue-100 border-blue-200 text-blue-700' : 'bg-white border-gray-200 text-slate-600 hover:bg-slate-50'}`}>
                                                    <Filter size={18} />
                                                </button>
                                            </div>
                                            {showFinFilters && (
                                                <div className="flex flex-wrap gap-2 w-full">
                                                    <select className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-slate-600 outline-none" value={finFilterType} onChange={e => setFinFilterType(e.target.value)}>
                                                        <option value="all">Todas as Movimentações</option>
                                                        <option value="in">Receitas (Entradas)</option>
                                                        <option value="out">Despesas (Saídas)</option>
                                                    </select>
                                                    <select className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-slate-600 outline-none" value={finFilterCategory} onChange={e => setFinFilterCategory(e.target.value)}>
                                                        <option value="all">Todas as Categorias</option>
                                                        {categories.map(c => <option key={c.id} value={c.name}>{c.name}</option>)}
                                                    </select>
                                                    <select className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-slate-600 outline-none" value={finFilterAccount} onChange={e => setFinFilterAccount(e.target.value)}>
                                                        <option value="all">Todas as Contas</option>
                                                        {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                                    </select>
                                                    {selectedRegion === 'all' && (
                                                        <select className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs font-medium text-slate-600 outline-none" value={finFilterRegion} onChange={e => setFinFilterRegion(e.target.value)}>
                                                            <option value="all">Todas as Regionais</option>
                                                            {regions.map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}
                                                        </select>
                                                    )}
                                                        </div>
                                            )}
                                        </div>
                                        <div className="overflow-x-auto w-full">
                                            <table className="w-full text-sm text-left whitespace-nowrap hidden md:table">
                                                <thead className="bg-slate-50 text-slate-500 font-medium border-b border-gray-100">
                                                    <tr>
                                                        <th className="p-4">Data</th>
                                                        <th className="p-4 w-48 max-w-xs">Descrição</th>
                                                        <th className="p-4 text-right">Valor</th>
                                                        <th className="p-4">Forma de Pagamento</th>
                                                        <th className="p-4 text-right">Valor Líquido</th>
                                                        <th className="p-4">Conta</th>
                                                        <th className="p-4">Cidade</th>
                                                        <th className="p-4 text-center">Ações</th>
                                                    </tr>
                                                </thead>
                                                <motion.tbody initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="divide-y divide-gray-100">
                                                    {paginatedTransactions.map((t, i) => (
                                                        <motion.tr variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} key={`${t.id}-${t.is_primary ? '1' : '2'}-${i}`} className="hover:bg-slate-50 transition-colors">
                                                            <td className="p-4 text-slate-500">{new Date(t.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</td>
                                                            <td className="p-4 font-bold text-slate-700 capitalize flex flex-col whitespace-normal break-words max-w-[200px]" title={t.label}>
                                                                {t.label.length > 30 ? t.label.substring(0, 30) + '...' : t.label}
                                                                {t.type === 'out' && t.expense_categories && <span className="text-[10px] text-slate-400 font-normal uppercase bg-slate-100 w-fit px-1 rounded mt-1">{t.expense_categories.name}</span>}
                                                            </td>
                                                            <td className={`p-4 text-right font-bold ${t.type === 'in' ? 'text-emerald-600' : 'text-red-600'}`}>
                                                                {t.type === 'in' ? '+' : '-'} R$ {Number(t.val).toFixed(2)}
                                                            </td>
                                                            <td className="p-4 capitalize text-slate-600 font-medium">
                                                                {t.type === 'in' ? (t.payment_method || '-') : '-'}
                                                            </td>
                                                            <td className={`p-4 text-right font-bold ${t.type === 'in' ? 'text-blue-600' : 'text-red-600'}`}>
                                                                {t.type === 'in' ? '+' : '-'} R$ {Number(t.net_val ?? t.val).toFixed(2)}
                                                            </td>
                                                            <td className="p-4">
                                                                <span className="text-[10px] font-bold uppercase px-2 py-1 rounded bg-slate-100 text-slate-600 border border-slate-200">
                                                                    {t.account_name}
                                                                </span>
                                                            </td>
                                                            <td className="p-4 text-slate-600">{t.city || '-'}</td>
                                                            <td className="p-4 text-center">
                                                                <div className="flex justify-center gap-2">
                                                                    <button onClick={() => openEditModal(t.type === 'in' ? 'appointment' : 'expense', t)} className="p-1.5 text-blue-400 hover:bg-blue-50 rounded"><Pencil size={16} /></button>
                                                                    {t.type === 'out' && (t.status === 'pending' || (typeof t.label === 'string' && t.label.startsWith('[PENDENTE:'))) && (
                                                                        <button onClick={() => {
                                                                            const match = typeof t.label === 'string' ? t.label.match(/\[PENDENTE: R\$ ([\d.]+)\] (.*)/) : null;
                                                                            const amt = t.requested_amount !== null && t.requested_amount !== undefined ? Number(t.requested_amount) : (match ? parseFloat(match[1]) : 0);
                                                                            const descClean = match ? match[2] : (t.label || 'Saída');
                                                                            if (amt > 0) handleApproveExpense(t.id, amt, descClean);
                                                                        }} className="p-1.5 text-orange-500 hover:bg-orange-50 rounded font-bold text-[10px] mt-1">APROVAR</button>
                                                                    )}
                                                                    {t.is_primary !== false && (
                                                                        <button onClick={() => handleDelete(t.type === 'in' ? 'appointments' : 'expenses', t.id)} className="p-1.5 text-red-400 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
                                                                    )}
                                                                </div>
                                                            </td>
                                                        </motion.tr>
                                                    ))}
                                                    {paginatedTransactions.length === 0 && (
                                                        <tr>
                                                            <td colSpan="8" className="p-8 text-center text-slate-500">Nenhuma movimentação encontrada para este filtro.</td>
                                                        </tr>
                                                    )}
                                                    </motion.tbody>
                                            </table>

                                            {/* Mobile Cards para Financeiro */}
                                            <motion.div initial="hidden" animate="show" variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="md:hidden flex flex-col gap-4 mt-2 mb-2">
                                                {paginatedTransactions.length === 0 ? (
                                                    <div className="p-8 text-center text-slate-500 border border-slate-100 rounded-xl bg-slate-50">Nenhuma movimentação encontrada para este filtro.</div>
                                                ) : paginatedTransactions.map((t, i) => (
                                                    <motion.div variants={{ hidden: { opacity: 0, scale: 0.95 }, show: { opacity: 1, scale: 1 } }} key={`mob-fin-${t.id}-${t.is_primary ? '1' : '2'}-${i}`} className="bg-white p-3 rounded-xl shadow-md border border-slate-200 flex flex-col gap-2">
                                                        <div className="flex justify-between items-start border-b border-slate-100 pb-2">
                                                            <div className="pr-2">
                                                                <p className="font-bold text-slate-800 capitalize leading-tight">{t.label.length > 40 ? t.label.substring(0, 40) + '...' : t.label}</p>
                                                                <p className="text-[11px] text-slate-500 mt-1">{new Date(t.date).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} • {t.city || '-'}</p>
                                                            </div>
                                                            <div className={`shrink-0 text-right font-bold text-lg ${t.type === 'in' ? 'text-emerald-600' : 'text-red-600'}`}>
                                                                {t.type === 'in' ? '+' : '-'} R$ {Number(t.val).toFixed(2)}
                                                            </div>
                                                        </div>
                                                        <div className="flex justify-between items-center text-xs mt-1 gap-3">
                                                            <div className="flex-1 space-y-1 bg-slate-50 border border-slate-200 shadow-sm rounded-lg p-2">
                                                                <div className="grid grid-cols-2 gap-2">
                                                                    <div>
                                                                        <span className="text-[9px] uppercase text-slate-400 font-bold block">Conta</span>
                                                                        <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white text-slate-600 border border-slate-200 inline-block truncate max-w-full">{t.account_name}</span>
                                                                    </div>
                                                                    <div>
                                                                        <span className="text-[9px] uppercase text-slate-400 font-bold block">Método / Categ</span>
                                                                        <span className="text-slate-600 capitalize break-words leading-tight block">{t.type === 'in' ? (t.payment_method || '-') : (t.expense_categories?.name || '-')}</span>
                                                                    </div>
                                                                </div>
                                                                {t.type === 'in' && (
                                                                    <div className="flex justify-between font-medium text-slate-600 border-t border-slate-200 pt-1 mt-1">
                                                                        <span className="capitalize text-[11px]">Valor Líquido</span>
                                                                        <span className="text-blue-600 font-bold">R$ {Number(t.net_val ?? t.val).toFixed(2)}</span>
                                                                    </div>
                                                                )}
                                                            </div>
                                                            <div className="flex shrink-0 gap-1 items-center">
                                                                <button onClick={() => openEditModal(t.type === 'in' ? 'appointment' : 'expense', t)} className="p-2 text-blue-500 bg-white hover:bg-blue-50 rounded-lg border border-slate-200 shadow-sm"><Pencil size={14}/></button>
                                                                {t.type === 'out' && (t.status === 'pending' || (typeof t.label === 'string' && t.label.startsWith('[PENDENTE:'))) && (
                                                                    <button onClick={() => {
                                                                        const match = typeof t.label === 'string' ? t.label.match(/\[PENDENTE: R\$ ([\d.]+)\] (.*)/) : null;
                                                                        const amt = t.requested_amount !== null && t.requested_amount !== undefined ? Number(t.requested_amount) : (match ? parseFloat(match[1]) : 0);
                                                                        const descClean = match ? match[2] : (t.label || 'Saída');
                                                                        if (amt > 0) handleApproveExpense(t.id, amt, descClean);
                                                                    }} className="p-2 text-orange-500 bg-white hover:bg-orange-50 rounded-lg border border-slate-200 shadow-sm font-bold text-[10px]">APROVAR</button>
                                                                )}
                                                                {t.is_primary !== false && (
                                                                    <button onClick={() => handleDelete(t.type === 'in' ? 'appointments' : 'expenses', t.id)} className="p-2 text-red-500 bg-white hover:bg-red-50 rounded-lg border border-slate-200 shadow-sm"><Trash2 size={14}/></button>
                                                                )}
                                                            </div>
                                                        </div>
                                                    </motion.div>
                                                ))}
                                            </motion.div>
                                        </div>
                                        <div className="flex justify-between items-center p-4 border-t border-gray-100 bg-white">
                                            <select value={finItemsPerPage} onChange={(e) => { setFinItemsPerPage(Number(e.target.value)); setFinCurrentPage(1); }} className="p-2 border border-gray-200 rounded-lg text-sm text-slate-600 outline-none">
                                                <option value={10}>10 por página</option>
                                                <option value={50}>50 por página</option>
                                                <option value={100}>100 por página</option>
                                            </select>
                                            <div className="flex gap-2">
                                                <button onClick={() => setFinCurrentPage(p => Math.max(1, p - 1))} disabled={finCurrentPage === 1} className="px-3 py-1 bg-slate-100 text-slate-600 rounded disabled:opacity-50">Anterior</button>
                                                <span className="px-3 py-1 text-sm text-slate-600 font-medium">Página {finCurrentPage} de {Math.ceil(filteredTransactions.length / finItemsPerPage) || 1}</span>
                                                <button onClick={() => setFinCurrentPage(p => p + 1)} disabled={finCurrentPage >= Math.ceil(filteredTransactions.length / finItemsPerPage)} className="px-3 py-1 bg-slate-100 text-slate-600 rounded disabled:opacity-50">Próxima</button>
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            )}

                            {activeTab === 'equipe' && (
                                <motion.div key="equipe" initial="hidden" animate="show" exit="exit" variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.2, staggerChildren: 0.1 } }, exit: { opacity: 0, y: -10, transition: { duration: 0.2 } } }} className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
                                    <div className="flex flex-col md:flex-row justify-between md:items-center gap-4 mb-6">
                                        <h3 className="font-bold text-slate-800 flex items-center gap-2"><Users size={20} className="text-blue-600" /> Gestão de Equipe</h3>
                                        
                                        <div className="flex items-center gap-4">
                                            <div className="flex items-center gap-2 bg-slate-50 p-1 rounded-lg border border-slate-200">
                                                <button onClick={() => setEquipeViewType('mensal')} className={`px-4 py-2 rounded-md text-sm font-bold transition-colors ${equipeViewType === 'mensal' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Mensal</button>
                                                <button onClick={() => setEquipeViewType('semanal')} className={`px-4 py-2 rounded-md text-sm font-bold transition-colors ${equipeViewType === 'semanal' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>Semanal</button>
                                            </div>
                                            
                                            {equipeViewType === 'semanal' && (
                                                <div className="flex items-center gap-3">
                                                    <button onClick={() => { const d = new Date(equipeCurrentWeekDate); d.setDate(d.getDate() - 7); setEquipeCurrentWeekDate(d); }} className="p-2 bg-slate-100 rounded-lg hover:bg-slate-200 text-slate-600"><ChevronLeft size={18} /></button>
                                                    <span className="text-sm font-bold text-slate-700 whitespace-nowrap">Semana {(() => {
                                                        const current = new Date(equipeCurrentWeekDate);
                                                        const day = current.getDay();
                                                        const diff = current.getDate() - day + (day === 0 ? -6 : 1);
                                                        const startW = new Date(current.setDate(diff));
                                                        return startW.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                                                    })()}</span>
                                                    <button onClick={() => { const d = new Date(equipeCurrentWeekDate); d.setDate(d.getDate() + 7); setEquipeCurrentWeekDate(d); }} className="p-2 bg-slate-100 rounded-lg hover:bg-slate-200 text-slate-600"><ChevronRight size={18} /></button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.1 } } }} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                        {commissionReport.map((rep, i) => (
                                            <motion.div key={rep.id || i} variants={{ hidden: { opacity: 0, scale: 0.9, y: 15 }, show: { opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } }} className="bg-slate-50 p-5 rounded-2xl border border-slate-200 group relative flex flex-col justify-between">
                                                <div>
                                                    <button onClick={() => { const installer = installers.find(inst => inst.id === rep.id); if (installer) openEditModal('installer', installer); }} className="absolute top-4 right-4 text-slate-300 hover:text-blue-500 p-1" title="Editar dados do instalador"><Pencil size={16} /></button>
                                                    <div className="flex items-center gap-2">
                                                        <p className="font-bold text-slate-800 text-lg">{rep.name}</p>
                                                    </div>
                                                    <p className="text-xs text-slate-500 font-medium mb-3 flex items-center gap-1.5 mt-0.5">
                                                        <span className="font-semibold text-slate-600">{rep.count} serviços</span>
                                                        <span>•</span>
                                                        <span>Meta: {rep.goal > 0 ? rep.goal : 'N/A'}</span>
                                                        <span>•</span>
                                                        <span className="uppercase text-[10px] bg-slate-200/70 text-slate-700 px-1.5 py-0.5 rounded font-bold">{rep.region_id || 'Geral'}</span>
                                                    </p>
                                                    {rep.goalReached && (
                                                        <div className="bg-green-100 text-green-700 text-xs font-bold px-2 py-1 rounded-lg w-fit mb-3 flex items-center gap-1">
                                                            🏆 Meta Atingida! {rep.bonusAmount > 0 ? `(+R$ ${rep.bonusAmount.toFixed(2)})` : ''}
                                                        </div>
                                                    )}
                                                    <div className="border-t border-slate-200 pt-3 flex justify-between items-center">
                                                        <div>
                                                            <span className="text-slate-400 text-xs font-medium block">A Pagar ({equipeViewType === 'semanal' ? 'Semana' : 'Mês'})</span>
                                                            <span className="text-[10px] text-slate-400">Padrão: R$ {rep.commissionRate.toFixed(2)}/serviço</span>
                                                        </div>
                                                        <p className="text-2xl font-bold text-slate-900">R$ {rep.total.toFixed(2)}</p>
                                                    </div>
                                                </div>

                                                <div className="mt-4 pt-3 border-t border-slate-200/80 space-y-2">
                                                    <button
                                                        onClick={() => setSelectedInstallerExtratoId(rep.id)}
                                                        className="w-full py-2.5 px-3 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm"
                                                    >
                                                        <Wallet size={15} />
                                                        Ver Extrato de Comissões ({rep.count})
                                                    </button>

                                                    <button
                                                        onClick={() => setExpandedInstallerId(expandedInstallerId === rep.id ? null : rep.id)}
                                                        className="w-full py-1 text-[11px] text-slate-500 hover:text-slate-700 font-semibold flex items-center justify-center gap-1 transition-colors"
                                                    >
                                                        <span>{expandedInstallerId === rep.id ? 'Ocultar lista rápida' : `Ver lista rápida (${rep.count})`}</span>
                                                        <ChevronDown size={14} className={`transition-transform duration-200 ${expandedInstallerId === rep.id ? 'rotate-180' : ''}`} />
                                                    </button>

                                                    {expandedInstallerId === rep.id && (
                                                        <div className="pt-2 space-y-2 max-h-60 overflow-y-auto pr-1 animate-in fade-in duration-150">
                                                            {rep.appointments.length === 0 ? (
                                                                <p className="text-xs text-slate-400 italic text-center py-2">Nenhum atendimento finalizado neste período.</p>
                                                            ) : (
                                                                rep.appointments.map(app => (
                                                                    <div key={app.id} className="bg-white p-2.5 rounded-xl border border-slate-200 flex justify-between items-center text-xs hover:border-slate-300 transition-colors shadow-2xs">
                                                                        <div className="pr-2 min-w-0">
                                                                            <p className="font-bold text-slate-800 truncate leading-tight">{app.vehicle_model || 'Veículo'}</p>
                                                                            <p className="text-[10px] text-slate-500 truncate">{app.customer_name} • {new Date(app.completed_at || app.appointment_at).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</p>
                                                                        </div>
                                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                                            <div className="text-right">
                                                                                <span className="font-bold text-emerald-600 block leading-tight">+ R$ {Number(app.finalCommission).toFixed(2)}</span>
                                                                                {app.isBonus && <span className="text-[8px] text-emerald-700 bg-emerald-50 px-1 py-0.2 rounded font-bold border border-emerald-100">Bônus</span>}
                                                                            </div>
                                                                            <button 
                                                                                onClick={() => openEditModal('appointment', app)} 
                                                                                className="p-1 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                                                                                title="Editar atendimento / comissão"
                                                                            >
                                                                                <Pencil size={12} />
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                ))
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            </motion.div>
                                        ))}
                                    </motion.div>
                                </motion.div>
                            )}

                            {activeTab === 'estoque' && (
                                <motion.div key="estoque" initial="hidden" animate="show" exit="exit" variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.2, staggerChildren: 0.08 } }, exit: { opacity: 0, y: -10, transition: { duration: 0.2 } } }} className="space-y-6">
                                    <div className="flex flex-col md:flex-row justify-between items-start md:items-center bg-white p-4 rounded-2xl shadow-sm border border-gray-100 gap-4">
                                        <div><h3 className="font-bold text-slate-700 flex items-center gap-2"><Package size={20} className="text-blue-600" /> Inventário {selectedRegion === 'all' ? 'Global' : selectedRegion}</h3></div>
                                        <div className="flex w-full md:w-auto gap-2">
                                            <select className="flex-1 md:w-auto p-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none" value={invSortOrder} onChange={e => setInvSortOrder(e.target.value)}>
                                                <option value="qty_desc">Mais Quantidade</option>
                                                <option value="qty_asc">Menos Quantidade</option>
                                                <option value="alpha">Ordem Alfabética</option>
                                            </select>
                                            {selectedRegion !== 'all' && <button onClick={() => setShowAddForm(!showAddForm)} className="bg-blue-600 text-white px-4 py-2 rounded-xl text-sm font-bold flex items-center justify-center gap-2 hover:bg-blue-500 whitespace-nowrap"><Plus size={18} /> Adicionar</button>}
                                        </div>
                                    </div>
                                    {showAddForm && (<form onSubmit={handleAddInventory} className="bg-slate-50 p-6 rounded-2xl grid grid-cols-4 gap-4 items-end border border-slate-200 animate-in slide-in-from-top-2"><div className="col-span-2"><label className="text-xs font-bold text-slate-500 mb-1 block">Item</label><input className="w-full p-3 border border-gray-200 rounded-xl" required value={newItem.name} onChange={e => setNewItem({ ...newItem, name: e.target.value })} /></div><div><label className="text-xs font-bold text-slate-500 mb-1 block">Qtd Inicial</label><input className="w-full p-3 border border-gray-200 rounded-xl" type="number" required value={newItem.quantity} onChange={e => setNewItem({ ...newItem, quantity: e.target.value })} /></div><button className="bg-emerald-600 text-white p-3 rounded-xl font-bold hover:bg-emerald-500">Salvar</button></form>)}
                                    <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                        {[...inventory].sort((a, b) => {
                                            if (invSortOrder === 'qty_desc') return b.quantity - a.quantity;
                                            if (invSortOrder === 'qty_asc') return a.quantity - b.quantity;
                                            return a.name.localeCompare(b.name);
                                        }).map((item, i) => { const isReporEstoque = item.quantity <= item.min_threshold && item.min_threshold >= 0; const isNaoDisponivel = item.quantity <= 0 && item.min_threshold < 0; return (<motion.div key={item.id} variants={{ hidden: { opacity: 0, scale: 0.9, y: 15 }, show: { opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 300, damping: 24 } } }} className="bg-white p-5 rounded-2xl shadow-sm border border-gray-100 flex justify-between items-center relative overflow-hidden group hover:border-blue-200 transition-colors">{isReporEstoque && <div className="absolute left-0 top-0 bottom-0 w-1.5 bg-red-500"></div>}<div>{isEditingNameInv === item.id ? (<div className="flex items-center gap-2"><input className="w-48 p-1.5 border border-blue-200 bg-blue-50 rounded font-bold text-slate-700 outline-none text-sm" autoFocus value={editInvForm.name || ''} onChange={e => setEditInvForm({ ...editInvForm, name: e.target.value })} /><button onClick={() => handleUpdateInventory(item.id)} className="bg-emerald-100 text-emerald-700 p-1.5 rounded hover:bg-emerald-200"><Save size={16} /></button><button onClick={() => setIsEditingNameInv(null)} className="text-slate-400 hover:text-slate-600 p-1.5"><X size={16} /></button></div>) : (<h4 className="font-bold text-slate-800 text-lg transition-colors flex items-center gap-2 group/title">{item.name}<button onClick={() => { setIsEditingNameInv(item.id); setEditInvForm(item); }} className="text-slate-300 hover:text-blue-500 opacity-0 group-hover/title:opacity-100 transition-opacity"><Pencil size={14} /></button></h4>)}<div className="mt-1 flex flex-wrap gap-2"><span className={`text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded-md ${(isReporEstoque || isNaoDisponivel) ? 'bg-red-100 text-red-600' : 'bg-slate-100 text-slate-500'}`}>{isReporEstoque ? 'Repor Estoque' : isNaoDisponivel ? 'Não Disponível' : 'Disponível'}</span>{selectedRegion === 'all' && <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-1 rounded-md bg-blue-50 text-blue-600 border border-blue-100">{regions.find(r => r.slug === item.region_id)?.name || item.region_id || 'Matriz'}</span>}</div></div><div className="text-right">{isEditingInv === item.id ? (<div className="flex items-end gap-2"><div className="flex flex-col"><label className="text-[9px] text-slate-500 uppercase font-bold text-center mb-0.5">Atual</label><input className="w-14 p-1.5 border border-blue-200 bg-blue-50 rounded text-center font-bold text-blue-700 outline-none" type="number" value={editInvForm.quantity} onChange={e => setEditInvForm({ ...editInvForm, quantity: e.target.value })} /></div><div className="flex flex-col"><label className="text-[9px] text-slate-500 uppercase font-bold text-center mb-0.5">Mín</label><input className="w-14 p-1.5 border border-slate-200 bg-slate-50 rounded text-center font-bold text-slate-700 outline-none" type="number" value={editInvForm.min_threshold} onChange={e => setEditInvForm({ ...editInvForm, min_threshold: e.target.value })} /></div><button onClick={() => handleUpdateInventory(item.id)} className="bg-emerald-100 text-emerald-700 p-1.5 rounded hover:bg-emerald-200"><Save size={18} /></button><button onClick={() => setIsEditingInv(null)} className="text-slate-400 hover:text-slate-600 p-1.5"><X size={18} /></button></div>) : (<div className="flex flex-col items-end gap-1"><span className="text-4xl font-bold text-slate-900 tracking-tight">{item.quantity}</span><button onClick={() => { setIsEditingInv(item.id); setEditInvForm(item); }} className="text-xs text-blue-600 hover:text-blue-800 font-bold">Ajustar</button></div>)}</div></motion.div>); })}
                                    </motion.div>
                                </motion.div>
                            )}

                            {activeTab === 'configuracoes' && (
                                <motion.div key="configuracoes" initial="hidden" animate="show" exit="exit" variants={{ hidden: { opacity: 0, y: 10 }, show: { opacity: 1, y: 0, transition: { duration: 0.2, staggerChildren: 0.1 } }, exit: { opacity: 0, y: -10, transition: { duration: 0.2 } } }} className="space-y-8">
                                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                                        <div className="space-y-6">
                                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                                                <button onClick={() => setShowAccountsSettings(!showAccountsSettings)} className="w-full p-6 flex justify-between items-center bg-white hover:bg-slate-50 transition-colors">
                                                    <h4 className="font-bold text-slate-800 flex items-center gap-2"><Banknote size={18} className="text-blue-600" /> Contas & Caixas</h4>
                                                    <ChevronDown size={20} className={`text-slate-400 transition-transform ${showAccountsSettings ? 'rotate-180' : ''}`} />
                                                </button>
                                                {showAccountsSettings && (
                                                    <div className="p-6 pt-0 border-t border-gray-100">
                                                        <motion.div variants={{ hidden: { opacity: 0 }, show: { opacity: 1, transition: { staggerChildren: 0.05 } } }} className="space-y-3 mb-6">{accounts.map(acc => (<motion.div variants={{ hidden: { opacity: 0, x: -10 }, show: { opacity: 1, x: 0 } }} key={acc.id} className={`flex justify-between items-center p-3 rounded-xl border transition-all ${acc.is_default ? 'bg-blue-50 border-blue-200 shadow-sm' : 'bg-white border-gray-100 hover:border-gray-300'}`}><div className="flex items-center gap-3">{acc.type === 'banco' && (<button onClick={() => handleSetDefault(acc.id)} className={`p-1.5 rounded-full transition-colors ${acc.is_default ? 'bg-yellow-100 text-yellow-600' : 'bg-gray-100 text-gray-400 hover:text-yellow-500'}`}><Star size={16} fill={acc.is_default ? "currentColor" : "none"} /></button>)}{acc.type === 'carteira' && <div className="w-7 h-7 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600"><Wallet size={14} /></div>}<div><p className={`font-bold text-sm ${acc.is_default ? 'text-blue-800' : 'text-slate-700'}`}>{acc.name} {acc.is_default && <span className="text-[10px] bg-blue-200 text-blue-800 px-1.5 py-0.5 rounded ml-1 font-bold">PADRÃO</span>}</p><p className="text-[10px] text-slate-400 uppercase font-bold tracking-wider">{acc.region_id ? `Regional ${acc.region_id}` : 'Global'}</p></div></div><div className="flex items-center"><button onClick={() => openEditModal('account', acc)} className="text-slate-300 hover:text-blue-500 p-2 transition-colors mr-1"><Pencil size={16} /></button><button onClick={() => handleDelete('accounts', acc.id)} className="text-slate-300 hover:text-red-500 p-2 transition-colors"><Trash2 size={16} /></button></div></motion.div>))}</motion.div>
                                                        <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                                                            <h5 className="font-bold text-slate-700 text-xs uppercase tracking-wide mb-3">Nova Conta</h5>
                                                            <form onSubmit={handleAddAccount} className="space-y-3"><div><label className="text-xs font-bold text-slate-500 mb-1 block">Nome da Instituição</label><input className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:border-blue-500 outline-none text-sm" required value={newAccount.name} onChange={e => setNewAccount({ ...newAccount, name: e.target.value })} placeholder="Ex: Nubank / Caixa Físico" /></div><div className="grid grid-cols-1 sm:grid-cols-3 gap-3"><div><label className="text-xs font-bold text-slate-500 mb-1 block">Tipo de Conta</label><select className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:border-blue-500 outline-none text-sm" value={newAccount.type} onChange={e => setNewAccount({ ...newAccount, type: e.target.value })}><option value="banco">Banco (Cartão/PIX)</option><option value="carteira">Caixa Físico</option></select></div><div><label className="text-xs font-bold text-slate-500 mb-1 block">Região</label><select className="w-full p-2.5 bg-white border border-gray-200 rounded-lg focus:border-blue-500 outline-none text-sm" value={newAccount.region_id || 'matriz'} onChange={e => setNewAccount({ ...newAccount, region_id: e.target.value })}><option value="matriz">Global / Matriz</option>{regions.filter(r => r.slug !== 'matriz').map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}</select></div><div><label className="text-xs font-bold text-slate-500 mb-1 block">Saldo Inicial</label><input type="number" step="0.01" className="w-full p-2.5 bg-white border border-gray-200 rounded-lg text-sm" value={newAccount.initial_balance} onChange={e => setNewAccount({ ...newAccount, initial_balance: e.target.value })} placeholder="Saldo Inicial..." /></div></div><button className="w-full bg-slate-800 text-white font-bold py-2.5 rounded-lg text-sm hover:bg-slate-700 transition-colors">Criar Conta</button></form>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                        <div className="space-y-6">
                                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                                                <button onClick={() => setShowRatesSettings(!showRatesSettings)} className="w-full p-6 flex justify-between items-center bg-white hover:bg-slate-50 transition-colors">
                                                    <h4 className="font-bold text-slate-800 flex items-center gap-2"><Settings size={18} className="text-slate-400" /> Taxas da Maquininha</h4>
                                                    <ChevronDown size={20} className={`text-slate-400 transition-transform ${showRatesSettings ? 'rotate-180' : ''}`} />
                                                </button>
                                                {showRatesSettings && (() => {
                                                    const filteredRatesSetting = rates.filter(r => {
                                                        if (ratesRegion === 'global') return !r.region_id;
                                                        return r.region_id === ratesRegion;
                                                    });
                                                    return (
                                                        <div className="p-6 pt-0 border-t border-gray-100 space-y-4">
                                                            <div className="flex items-center justify-between gap-4 mt-4">
                                                                <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Filtrar por Regional:</label>
                                                                <select className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none" value={ratesRegion} onChange={e => setRatesRegion(e.target.value)}>
                                                                    <option value="global">Taxas Gerais (Padrão)</option>
                                                                    {regions.filter(r => r.slug !== 'matriz').map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}
                                                                </select>
                                                            </div>
                                                            {filteredRatesSetting.length === 0 ? (
                                                                <div className="p-6 text-center bg-slate-50 rounded-xl border border-dashed border-slate-300">
                                                                    <p className="text-sm text-slate-500 mb-4">Esta regional não possui taxas de maquininha configuradas. Deseja copiar as taxas padrão global?</p>
                                                                    <button onClick={handleInitializeRates} className="bg-blue-600 hover:bg-blue-700 text-white font-bold px-4 py-2 rounded-xl text-sm transition-colors">
                                                                        Copiar Taxas Padrão
                                                                    </button>
                                                                </div>
                                                            ) : (
                                                                <div className="overflow-hidden rounded-xl border border-gray-100"><table className="w-full text-sm"><thead className="bg-slate-50 text-slate-500 font-medium"><tr><th className="p-3 text-left">Parcelamento</th><th className="p-3 text-right">Taxa (%)</th></tr></thead><tbody className="divide-y divide-gray-100">{filteredRatesSetting.map(rate => (<tr key={rate.id} className="hover:bg-slate-50 transition-colors"><td className="p-3 font-medium text-slate-700 capitalize">{rate.method} {rate.installments > 1 && `${rate.installments}x`}</td><td className="p-3 text-right">{editingRate?.id === rate.id ? (<div className="flex justify-end gap-2"><input className="w-16 p-1 border border-blue-300 rounded text-center font-bold text-blue-600 outline-none" type="number" step="0.01" autoFocus value={editingRate.rate_percent} onChange={e => setEditingRate({ ...editingRate, rate_percent: e.target.value })} /><button onClick={() => handleUpdateRate(editingRate)} className="text-emerald-600 font-bold hover:text-emerald-700 text-xs">OK</button></div>) : (<button onClick={() => setEditingRate(rate)} className="text-slate-500 hover:text-blue-600 font-bold transition-colors border-b border-dashed border-slate-300 hover:border-blue-400">{rate.rate_percent}%</button>)}</td></tr>))}</tbody></table></div>
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </div>

                                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                                                <button onClick={() => setShowCategoriesSettings(!showCategoriesSettings)} className="w-full p-6 flex justify-between items-center bg-white hover:bg-slate-50 transition-colors">
                                                    <h4 className="font-bold text-slate-800 flex items-center gap-2"><PieIcon size={18} className="text-purple-500" /> Categorias de Despesa</h4>
                                                    <ChevronDown size={20} className={`text-slate-400 transition-transform ${showCategoriesSettings ? 'rotate-180' : ''}`} />
                                                </button>
                                                {showCategoriesSettings && (
                                                    <div className="p-6 pt-0 border-t border-gray-100">
                                                        <div className="flex gap-2 mb-4"><input className="flex-1 p-2 border rounded-lg text-sm bg-slate-50" placeholder="Nova Categoria..." value={newCategory} onChange={e => setNewCategory(e.target.value)} /><button onClick={handleAddCategory} className="bg-blue-600 text-white px-4 rounded-lg font-bold text-sm">Add</button></div><div className="flex flex-wrap gap-2">{categories.map(c => <span key={c.id} className="bg-slate-100 border border-slate-200 text-slate-700 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-2">{c.name} <button onClick={() => handleDelete('expense_categories', c.id)} className="text-slate-400 hover:text-red-500 bg-white p-0.5 rounded shadow-sm"><X size={12} /></button></span>)}</div>
                                                    </div>
                                                )}
                                            </div>

                                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
                                                <button onClick={() => setShowGoalsSettings(!showGoalsSettings)} className="w-full p-6 flex justify-between items-center bg-white hover:bg-slate-50 transition-colors">
                                                    <h4 className="font-bold text-slate-800 flex items-center gap-2"><Trophy size={18} className="text-yellow-500" /> Metas Mensais</h4>
                                                    <ChevronDown size={20} className={`text-slate-400 transition-transform ${showGoalsSettings ? 'rotate-180' : ''}`} />
                                                </button>
                                                {showGoalsSettings && (
                                                    <div className="p-6 pt-0 border-t border-gray-100 space-y-4">
                                                        <div className="flex items-center justify-between gap-4 mt-4">
                                                            <label className="text-xs font-bold text-slate-500 uppercase tracking-wider">Mês das Metas:</label>
                                                            <input 
                                                                type="month" 
                                                                className="p-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none cursor-pointer font-bold" 
                                                                value={goalsMonth} 
                                                                onChange={e => setGoalsMonth(e.target.value)} 
                                                            />
                                                        </div>
                                                        <form onSubmit={handleSaveGoals} className="space-y-4 pt-2">
                                                            {regions.filter(r => r.slug !== 'matriz').map(r => (
                                                                <div key={r.slug} className="flex items-center justify-between p-3 bg-slate-50 rounded-xl border border-slate-100">
                                                                    <span className="text-sm font-bold text-slate-700">{r.name}</span>
                                                                    <div className="flex items-center gap-2">
                                                                        <input 
                                                                            type="number" 
                                                                            className="w-24 p-2 bg-white border border-gray-200 rounded-lg text-sm text-right font-bold text-slate-700 outline-none focus:border-blue-500" 
                                                                            min="0"
                                                                            value={editingGoals[r.slug] ?? '0'} 
                                                                            onChange={e => setEditingGoals({ ...editingGoals, [r.slug]: e.target.value })} 
                                                                            placeholder="0"
                                                                        />
                                                                        <span className="text-xs font-medium text-slate-400">volantes</span>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                            <button type="submit" className="w-full bg-slate-800 text-white font-bold py-2.5 rounded-lg text-sm hover:bg-slate-700 transition-colors">
                                                                Salvar Metas
                                                            </button>
                                                        </form>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </motion.div>
                            )}
                        </AnimatePresence>
                            {activeTab === 'bot' && (
                                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
                                    <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                                        <div>
                                            <h2 className="text-2xl font-bold text-slate-800">Bot AI</h2>
                                            <p className="text-sm text-slate-500">Gerencie a IA de atendimento</p>
                                        </div>
                                    </div>

                                    {/* Sub-abas */}
                                    <div className="flex overflow-x-auto gap-2 bg-slate-100 p-1 rounded-xl">
                                        {['script', 'faq', 'regionais', 'agenda', 'chat', 'conversas'].map(sub => (
                                            <button key={sub} onClick={() => setActiveBotTab(sub)} className={`px-4 py-2 rounded-lg text-sm font-semibold capitalize whitespace-nowrap transition-colors ${activeBotTab === sub ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500 hover:text-slate-800'}`}>
                                                {sub}
                                            </button>
                                        ))}
                                    </div>

                                    {activeBotTab === 'script' && (
                                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 space-y-6">
                                            <div className="space-y-2">
                                                <label className="block text-sm font-bold text-slate-700">Texto das Fotos (photo_caption)</label>
                                                <p className="text-xs text-slate-500">Enviado logo após as fotos do catálogo.</p>
                                                <textarea className="w-full h-24 p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" value={botPhotoCaption} onChange={e => setBotPhotoCaption(e.target.value)} />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="block text-sm font-bold text-slate-700">Texto de Escassez (scarcity_text)</label>
                                                <p className="text-xs text-slate-500">Dica: Use as variáveis {'{city}'} e {'{date}'}.</p>
                                                <textarea className="w-full h-24 p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" value={botScarcityText} onChange={e => setBotScarcityText(e.target.value)} />
                                                <div className="bg-blue-50 p-3 rounded-lg text-sm text-blue-800 border border-blue-100 mt-2">
                                                    <strong>Preview:</strong> {botScarcityText.replace(/\{city\}/g, 'Belo Horizonte').replace(/\{date\}/g, 'Sexta-feira')}
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <label className="block text-sm font-bold text-slate-700">Informações do Serviço (info_text)</label>
                                                <p className="text-xs text-slate-500">Bloco de informações sobre como funciona o serviço, duração, etc.</p>
                                                <textarea className="w-full h-32 p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" value={botInfoText} onChange={e => setBotInfoText(e.target.value)} />
                                            </div>

                                            <div className="space-y-2">
                                                <label className="block text-sm font-bold text-slate-700">Texto de Fechamento (closing_text)</label>
                                                <p className="text-xs text-slate-500">Ex: Fica melhor agendar de manhã ou de tarde?</p>
                                                <textarea className="w-full h-24 p-4 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" value={botClosingText} onChange={e => setBotClosingText(e.target.value)} />
                                            </div>

                                            <button onClick={handleSaveBotScript} disabled={!botScriptReady} title={!botScriptReady ? 'Aguardando carregar as configurações atuais' : ''} className="bg-blue-600 text-white font-bold py-2.5 px-6 rounded-xl text-sm hover:bg-blue-700 transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                                                <Save size={18} /> Salvar Configurações
                                            </button>
                                        </div>
                                    )}

                                    {activeBotTab === 'faq' && (
                                        <div className="space-y-6">
                                            <form onSubmit={handleAddFaq} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col md:flex-row gap-4">
                                                <input type="text" name="question" placeholder="Pergunta (Ex: Qual o valor?)" className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" />
                                                <input type="text" name="answer" placeholder="Resposta" className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" />
                                                <button type="submit" className="bg-blue-600 text-white font-bold py-3 px-6 rounded-xl text-sm hover:bg-blue-700 transition-colors">Adicionar FAQ</button>
                                            </form>
                                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 divide-y divide-gray-100">
                                                {botFaqs.map(faq => (
                                                    <div key={faq.id} className="p-4 flex items-start justify-between gap-4">
                                                        <div>
                                                            <p className="font-bold text-slate-800">{faq.question}</p>
                                                            <p className="text-sm text-slate-600 mt-1">{faq.answer}</p>
                                                        </div>
                                                        <button onClick={() => handleDeleteFaq(faq.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={18} /></button>
                                                    </div>
                                                ))}
                                                {botFaqs.length === 0 && <div className="p-8 text-center text-slate-500">Nenhuma FAQ cadastrada.</div>}
                                            </div>
                                        </div>
                                    )}

                                    {activeBotTab === 'regionais' && (
                                        <div className="space-y-6">
                                            <form onSubmit={handleAddRegional} className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 flex flex-col md:flex-row gap-4">
                                                <input type="text" name="region" placeholder="Região (ex: divinopolis)" className="w-full md:w-1/4 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" />
                                                <input type="text" name="city" placeholder="Cidade (ex: Itaúna)" className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" />
                                                <input type="text" name="date" placeholder="Data (ex: Sábado, 12/08)" className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 outline-none focus:border-blue-500" />
                                                <button type="submit" className="bg-blue-600 text-white font-bold py-3 px-6 rounded-xl text-sm hover:bg-blue-700 transition-colors">Adicionar</button>
                                            </form>
                                            <div className="bg-white rounded-2xl shadow-sm border border-gray-100">
                                                <table className="w-full text-left border-collapse">
                                                    <thead>
                                                        <tr className="bg-slate-50 border-b border-gray-100 text-slate-500 text-xs uppercase tracking-wider">
                                                            <th className="p-4 font-bold">Região</th>
                                                            <th className="p-4 font-bold">Cidade</th>
                                                            <th className="p-4 font-bold">Data Atendimento</th>
                                                            <th className="p-4 font-bold w-16 text-center">Ações</th>
                                                        </tr>
                                                    </thead>
                                                    <tbody className="divide-y divide-gray-100">
                                                        {botRegionais.map(reg => (
                                                            <tr key={reg.id} className="hover:bg-slate-50">
                                                                <td className="p-4 font-semibold text-slate-700 capitalize">{reg.region}</td>
                                                                <td className="p-4 text-sm text-slate-700">{reg.city}</td>
                                                                <td className="p-4 text-sm text-slate-600">{reg.attendance_date}</td>
                                                                <td className="p-4 text-center">
                                                                    <button onClick={() => handleDeleteRegional(reg.id)} className="p-1 text-red-500 hover:bg-red-50 rounded-lg"><Trash2 size={16} /></button>
                                                                </td>
                                                            </tr>
                                                        ))}
                                                    </tbody>
                                                </table>
                                            </div>
                                        </div>
                                    )}

                                    {activeBotTab === 'agenda' && (
                                        <div className="space-y-4">
                                            <div className="bg-white border border-gray-100 rounded-2xl p-5">
                                                <h3 className="font-bold text-slate-800 mb-1">Agenda das regionais</h3>
                                                <p className="text-xs text-slate-500 mb-3">Cole <b>uma linha por data</b>, no formato <b>Cidade dd/mm</b> (ex.: <code>Divinópolis 05/12</code>). A <b>mesma cidade pode ter várias datas</b> — todas são guardadas. Também aceita <code>dd/mm/aaaa</code>.</p>
                                                <textarea className="w-full h-40 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono text-slate-700 outline-none focus:border-blue-500"
                                                    value={agendaTexto} onChange={e => setAgendaTexto(e.target.value)}
                                                    placeholder={"Divinópolis 27/11\nSete Lagoas 26/11\nPedro Leopoldo 30/11"} />
                                                <div className="flex flex-wrap gap-3 mt-3 items-center">
                                                    <button onClick={handleSalvarAgenda} disabled={agendaSalvando} className="bg-blue-600 text-white font-bold py-2.5 px-5 rounded-xl text-sm hover:bg-blue-700 disabled:opacity-50">
                                                        {agendaSalvando ? 'Salvando…' : 'Salvar agenda'}
                                                    </button>
                                                    {agendaResultado && <div className="text-xs text-slate-600">{agendaResultado}</div>}
                                                </div>
                                            </div>
                                            <div className="bg-white border border-gray-100 rounded-2xl p-5">
                                                <h3 className="font-bold text-slate-800 mb-3">Cidades e datas ({botCalendarios.filter(c => Array.isArray(c.attendance_dates) && c.attendance_dates.length).length}/{botCalendarios.length} com data)</h3>
                                                <div className="grid md:grid-cols-2 gap-2">
                                                    {botCalendarios.map(c => {
                                                        const ds = Array.isArray(c.attendance_dates) && c.attendance_dates.length
                                                            ? c.attendance_dates.map(d => d.slice(8, 10) + '/' + d.slice(5, 7)).join(', ')
                                                            : (c.attendance_date ? c.attendance_date.slice(8, 10) + '/' + c.attendance_date.slice(5, 7) : null);
                                                        return (
                                                            <div key={c.city} className="flex justify-between items-start gap-3 text-sm border border-slate-100 rounded-lg px-3 py-2">
                                                                <span className="text-slate-700 shrink-0">{c.city}</span>
                                                                <span className={'font-mono text-right ' + (ds ? 'text-emerald-600' : 'text-slate-400')}>{ds || 'sem data'}</span>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {activeBotTab === 'chat' && (
                                        <div className="flex flex-col md:flex-row gap-6">
                                            <div className="w-full md:w-1/3 bg-white p-6 rounded-2xl shadow-sm border border-gray-100 space-y-4">
                                                <h3 className="font-bold text-slate-800">Parâmetros do Teste</h3>
                                                <input type="text" placeholder="Nome do Cliente" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" value={botTestForm.contactName} onChange={e => setBotTestForm({...botTestForm, contactName: e.target.value})} />
                                                <input type="text" placeholder="Cidade" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" value={botTestForm.city} onChange={e => setBotTestForm({...botTestForm, city: e.target.value})} />
                                                <input type="text" placeholder="Data Atendimento" className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm" value={botTestForm.attendanceDate} onChange={e => setBotTestForm({...botTestForm, attendanceDate: e.target.value})} />
                                                <button onClick={() => setChatHistory([])} className="w-full py-2 bg-slate-100 text-slate-600 rounded-xl text-sm font-bold">Limpar Chat</button>
                                            </div>
                                            <div className="flex-1 bg-white rounded-2xl shadow-sm border border-gray-100 flex flex-col h-[600px]">
                                                <div className="p-4 border-b border-gray-100 bg-slate-50 rounded-t-2xl flex items-center gap-3">
                                                    <div className="w-10 h-10 bg-blue-600 rounded-full flex items-center justify-center text-white"><BotMessageSquare size={20} /></div>
                                                    <div>
                                                        <p className="font-bold text-slate-800">Bot Teste</p>
                                                        <p className="text-xs text-green-600 font-medium">Online</p>
                                                    </div>
                                                </div>
                                                <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-slate-50/50">
                                                    {chatHistory.map((msg, i) => (
                                                        <div key={i} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                                                            <div className={`max-w-[80%] p-3 rounded-2xl text-sm ${msg.role === 'user' ? 'bg-blue-600 text-white rounded-br-none' : 'bg-white border border-gray-200 text-slate-700 rounded-bl-none shadow-sm'}`}>
                                                                {msg.content}
                                                                {msg.photos && msg.photos.length > 0 && (
                                                                    <div className="flex flex-col gap-2 mt-2">
                                                                        {msg.photos.map((p, idx) => (
                                                                            <img key={idx} src={p} alt="Foto do bot" className="w-full h-auto rounded-lg" />
                                                                        ))}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>
                                                    ))}
                                                    {chatHistory.length === 0 && <div className="text-center text-slate-400 mt-10 text-sm">Envie uma mensagem para começar</div>}
                                                </div>
                                                <form onSubmit={handleTestChat} className="p-4 border-t border-gray-100 bg-white rounded-b-2xl flex gap-2">
                                                    <input type="text" placeholder="Digite uma mensagem..." className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl text-sm outline-none focus:border-blue-500" value={botTestForm.message} onChange={e => setBotTestForm({...botTestForm, message: e.target.value})} />
                                                    <button type="submit" className="w-12 h-12 bg-blue-600 text-white flex items-center justify-center rounded-xl hover:bg-blue-700 transition-colors"><Send size={18} /></button>
                                                </form>
                                            </div>
                                        </div>
                                    )}

                                    {activeBotTab === 'conversas' && (
                                        <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col md:flex-row h-[700px]">
                                            <div className="w-full md:w-1/3 border-r border-gray-100 overflow-y-auto bg-slate-50">
                                                {botConversations.map(conv => (
                                                    <div key={conv.contact_id} className={`p-4 border-b border-gray-100 hover:bg-white cursor-pointer transition-colors ${botTestForm.activeConvId === conv.contact_id ? 'bg-white shadow-sm' : ''}`} onClick={() => setBotTestForm({...botTestForm, activeConvId: conv.contact_id})}>
                                                        <div className="flex justify-between items-center mb-1">
                                                            <p className="font-bold text-slate-800 truncate">{conv.contact_id}</p>
                                                            <span className="text-[10px] text-slate-400">{new Date(conv.lastMessageAt).toLocaleDateString()}</span>
                                                        </div>
                                                        <p className="text-xs text-slate-500 truncate">{conv.messages[conv.messages.length - 1]?.content}</p>
                                                    </div>
                                                ))}
                                            </div>
                                            <div className="flex-1 flex flex-col bg-slate-50/50">
                                                {botTestForm.activeConvId ? (() => {
                                                    const conv = botConversations.find(c => c.contact_id === botTestForm.activeConvId);
                                                    return (
                                                        <>
                                                            <div className="p-4 border-b border-gray-100 bg-white font-bold text-slate-800 shadow-sm z-10 flex justify-between items-center">
                                                                <span>Conversa: {conv.contact_id}</span>
                                                            </div>
                                                            <div className="flex-1 p-4 overflow-y-auto space-y-4">
                                                                {conv.messages.map((msg) => (
                                                                    <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'}`}>
                                                                        <div className={`max-w-[80%] p-3 rounded-2xl text-sm relative group ${msg.role === 'user' ? 'bg-white border border-gray-200 text-slate-700 rounded-bl-none shadow-sm' : 'bg-green-600 text-white rounded-br-none'}`}>
                                                                            {msg.content}
                                                                            <div className="flex gap-1 mt-2 justify-end opacity-50 hover:opacity-100 transition-opacity">
                                                                                <button onClick={() => handleRateConversation(msg.id, 'up')} className={`p-1 rounded ${msg.rating === 'up' ? 'text-blue-500 bg-blue-50' : 'text-slate-400 hover:bg-slate-100'}`}><ThumbsUp size={14} /></button>
                                                                                <button onClick={() => handleRateConversation(msg.id, 'down')} className={`p-1 rounded ${msg.rating === 'down' ? 'text-red-500 bg-red-50' : 'text-slate-400 hover:bg-slate-100'}`}><ThumbsDown size={14} /></button>
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </>
                                                    );
                                                })() : (
                                                    <div className="flex-1 flex items-center justify-center text-slate-400 text-sm">Selecione uma conversa à esquerda</div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </motion.div>
                            )}
                        </div>
                    )}
                </main>
            </div >

            {/* COMPONENTES EXTRAS (Modais e Navegação) */}
            {BottomNav()}

            {showEditModal && editingItem && (<div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"><div className={`bg-white rounded-2xl w-full ${modalType === 'appointment' ? 'max-w-xl' : 'max-w-md'} p-6 shadow-2xl animate-in zoom-in-95 max-h-[90vh] overflow-y-auto`}><h3 className="text-xl font-bold mb-4 text-slate-900 flex items-center gap-2"><Pencil size={20} /> Editar Item</h3><div className="space-y-4">{modalType === 'appointment' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-3">
                        <h4 className="font-bold text-slate-600 text-[10px] tracking-wider uppercase border-b border-gray-100 pb-1 mb-2">Serviço</h4>
                        {editingItem.status === 'concluido' && (
                            <div><label className="text-[10px] font-bold uppercase text-slate-500">Data Conclusão</label><input type="datetime-local" className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-sm text-slate-800" value={editingItem.completed_at && !isNaN(new Date(editingItem.completed_at).getTime()) ? new Date(new Date(editingItem.completed_at).getTime() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ''} onChange={e => setEditingItem({ ...editingItem, completed_at: e.target.value ? new Date(e.target.value).toISOString() : null })} /></div>
                        )}
                        <div><label className="text-[10px] font-bold uppercase text-slate-500">Veículo</label><input className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-sm text-slate-800" value={editingItem.vehicle_model || ''} onChange={e => setEditingItem({ ...editingItem, vehicle_model: e.target.value })} /></div>
                        <div><label className="text-[10px] font-bold uppercase text-slate-500">Cliente</label><input className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-sm text-slate-800" value={editingItem.customer_name || ''} onChange={e => setEditingItem({ ...editingItem, customer_name: e.target.value })} /></div>
                        <div>
                            <label className="text-[10px] font-bold uppercase text-slate-500">Cidade (Atendimento)</label>
                            <select className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-sm text-slate-800" value={editingItem.calendar_name || ''} onChange={e => setEditingItem({ ...editingItem, calendar_name: e.target.value })}>
                                <option value="">Não informada</option>
                                {(editingItem.region_id && CITIES_BY_REGION[editingItem.region_id] 
                                    ? CITIES_BY_REGION[editingItem.region_id] 
                                    : Object.values(CITIES_BY_REGION).flat()
                                ).sort().map(city => <option key={city} value={city}>{city}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold uppercase text-slate-500">Revestimento Utilizado</label>
                            <select className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-sm text-slate-800" value={editingItem.material_used_id || ''} onChange={e => setEditingItem({ ...editingItem, material_used_id: e.target.value })}>
                                <option value="">Nenhum/Avulso</option>
                                {inventory.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                            </select>
                        </div>
                        <div>
                            <label className="text-[10px] font-bold uppercase text-slate-500">Instalador Responsável</label>
                            <select 
                                className="w-full p-2 border border-slate-200 bg-slate-50 rounded-lg text-sm text-slate-800" 
                                value={editingItem.user_id || ''} 
                                onChange={e => {
                                    const newUid = e.target.value;
                                    const inst = installers.find(i => i.id === newUid);
                                    const shouldUpdateComm = editingItem.commission_amount === undefined || editingItem.commission_amount === null || editingItem.commission_amount === '' || Number(editingItem.commission_amount) === 0;
                                    setEditingItem({ 
                                        ...editingItem, 
                                        user_id: newUid || null,
                                        commission_amount: shouldUpdateComm && inst ? inst.commission_rate : editingItem.commission_amount
                                    });
                                }}
                            >
                                <option value="">Não atribuído</option>
                                {installers.map(inst => (
                                    <option key={inst.id} value={inst.id}>
                                        {inst.full_name || inst.name || inst.email} ({inst.region_id || 'Geral'})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                    <div className="space-y-3">
                        <h4 className="font-bold text-slate-600 text-[10px] tracking-wider uppercase border-b border-gray-100 pb-1 mb-2 flex items-center justify-between">
                            Pagamento
                            <label className="flex items-center gap-1.5 cursor-pointer lowercase text-[10px] text-blue-600 font-bold bg-blue-50 px-2 rounded-full py-0.5">
                                Dividir?
                                <input type="checkbox" checked={editingItem.is_split_payment || false} onChange={e => setEditingItem({ ...editingItem, is_split_payment: e.target.checked })} className="w-3 h-3 cursor-pointer" />
                            </label>
                        </h4>

                        <div className="space-y-2 bg-slate-50/50 p-2 rounded-xl border border-slate-100">
                            <div className="flex gap-2">
                                <div className="flex-1"><label className="text-[10px] font-bold uppercase text-slate-500">Valor 1</label><input type="number" step="0.01" className="w-full p-2 border border-slate-200 rounded-lg text-sm font-bold text-emerald-700" value={editingItem.gross_amount || ''} onChange={e => setEditingItem({ ...editingItem, gross_amount: e.target.value })} /></div>
                                <div className="flex-1">
                                    <label className="text-[10px] font-bold uppercase text-slate-500">Método 1</label>
                                    <select className="w-full p-2 border border-slate-200 rounded-lg text-sm" value={editingItem.payment_method || ''} onChange={e => setEditingItem({ ...editingItem, payment_method: e.target.value })}>
                                        <option value="">...</option><option value="dinheiro">Dinheiro</option><option value="pix">PIX</option><option value="debito">Débito</option><option value="credito">Crédito</option>
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-[10px] font-bold uppercase text-slate-500">Conta 1</label>
                                <select className="w-full p-2 border border-slate-200 rounded-lg text-sm text-slate-700" value={editingItem._new_account_id || editingItem.account_id || ''} onChange={e => setEditingItem({ ...editingItem, _new_account_id: e.target.value })}>
                                    <option value="">Selecione...</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                </select>
                            </div>
                        </div>

                        {editingItem.is_split_payment && (
                            <div className="space-y-2 bg-blue-50/50 p-2 rounded-xl border border-blue-100 mt-2 animate-in fade-in slide-in-from-top-2">
                                <div className="flex gap-2">
                                    <div className="flex-1"><label className="text-[10px] font-bold uppercase text-blue-600">Valor 2</label><input type="number" step="0.01" className="w-full p-2 border border-blue-200 rounded-lg text-sm font-bold text-emerald-700 bg-white" value={editingItem.gross_amount_2 || ''} onChange={e => setEditingItem({ ...editingItem, gross_amount_2: e.target.value })} /></div>
                                    <div className="flex-1">
                                        <label className="text-[10px] font-bold uppercase text-blue-600">Método 2</label>
                                        <select className="w-full p-2 border border-blue-200 rounded-lg text-sm bg-white" value={editingItem.payment_method_2 || ''} onChange={e => setEditingItem({ ...editingItem, payment_method_2: e.target.value })}>
                                            <option value="">...</option><option value="dinheiro">Dinheiro</option><option value="pix">PIX</option><option value="debito">Débito</option><option value="credito">Crédito</option>
                                        </select>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-[10px] font-bold uppercase text-blue-600">Conta 2</label>
                                    <select className="w-full p-2 border border-blue-200 rounded-lg text-sm text-slate-700 bg-white" value={editingItem._new_account_id_2 || editingItem.account_id_2 || ''} onChange={e => setEditingItem({ ...editingItem, _new_account_id_2: e.target.value })}>
                                        <option value="">Selecione...</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                </div>
                            </div>
                        )}

                        <div className="space-y-1.5 bg-emerald-50/70 p-2.5 rounded-xl border border-emerald-200 mt-2">
                            <div className="flex items-center justify-between">
                                <label className="text-[10px] font-bold uppercase text-emerald-800 flex items-center gap-1.5">
                                    <Wallet size={13} className="text-emerald-600" />
                                    Comissão do Instalador (R$)
                                </label>
                                {editingItem.user_id && (() => {
                                    const inst = installers.find(i => i.id === editingItem.user_id);
                                    return inst ? (
                                        <span className="text-[10px] text-emerald-700 font-semibold lowercase">
                                            padrão: R$ {Number(inst.commission_rate || 0).toFixed(2)}
                                        </span>
                                    ) : null;
                                })()}
                            </div>
                            <input 
                                type="number" 
                                step="0.01" 
                                className="w-full p-2 border border-emerald-300 bg-white rounded-lg text-sm font-bold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-500" 
                                placeholder="0.00"
                                value={editingItem.commission_amount ?? ''} 
                                onChange={e => setEditingItem({ ...editingItem, commission_amount: e.target.value })} 
                            />
                            <p className="text-[9px] text-emerald-700/80 leading-tight">
                                Altere este valor para definir a comissão específica deste atendimento.
                            </p>
                        </div>

                        <p className="text-[10px] text-slate-500 bg-slate-100 p-2 rounded-lg leading-tight mt-2 border border-slate-200">Valores líquidos recalculam sozinhos. Alterar revestimento <strong className="text-emerald-600">agora atualiza o estoque</strong> automaticamente.</p>
                    </div>
                </div>
            )}{modalType === 'expense' && (<><div><label className="text-xs font-bold text-slate-500">Descrição</label><input className="w-full p-3 border rounded-xl" value={editingItem.description} onChange={e => setEditingItem({ ...editingItem, description: e.target.value })} /></div><div><label className="text-xs font-bold text-slate-500">Data</label><input type="date" className="w-full p-3 border rounded-xl" value={editingItem.date ? editingItem.date.slice(0, 10) : ''} onChange={e => setEditingItem({ ...editingItem, date: e.target.value + 'T12:00:00Z' })} /></div><div><label className="text-xs font-bold text-slate-500">Valor (R$)</label><input type="number" className="w-full p-3 border rounded-xl" value={editingItem.amount} onChange={e => setEditingItem({ ...editingItem, amount: e.target.value })} /></div><div><label className="text-xs font-bold text-slate-500">Conta Origem</label><select className="w-full p-3 border rounded-xl" value={editingItem.account_id} onChange={e => setEditingItem({ ...editingItem, account_id: e.target.value })}><option value="">Selecione...</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div></>)}{modalType === 'installer' && (<><div><label className="text-xs font-bold text-slate-500">Nome Completo</label><input className="w-full p-3 border rounded-xl" value={editingItem.full_name || ''} onChange={e => setEditingItem({ ...editingItem, full_name: e.target.value })} /></div><div><label className="text-xs font-bold text-slate-500">Comissão Padrão (R$)</label><input type="number" className="w-full p-3 border rounded-xl" value={editingItem.commission_rate || ''} onChange={e => setEditingItem({ ...editingItem, commission_rate: e.target.value })} /></div><div><label className="text-xs font-bold text-slate-500">Comissão Extra (Por Serviço) se bater meta</label><input type="number" className="w-full p-3 border rounded-xl" value={editingItem.extra_commission_rate || 0} onChange={e => setEditingItem({ ...editingItem, extra_commission_rate: e.target.value })} /></div></>)}{modalType === 'account' && (<><div><label className="text-xs font-bold text-slate-500">Nome da Conta</label><input className="w-full p-3 border rounded-xl" value={editingItem.name || ''} onChange={e => setEditingItem({ ...editingItem, name: e.target.value })} /></div><div><label className="text-xs font-bold text-slate-500">Tipo de Conta</label><select className="w-full p-3 border rounded-xl" value={editingItem.type || 'banco'} onChange={e => setEditingItem({ ...editingItem, type: e.target.value })}><option value="banco">Banco (Cartão/PIX)</option><option value="carteira">Caixa Físico</option></select></div><div><label className="text-xs font-bold text-slate-500">Região</label><select className="w-full p-3 border rounded-xl" value={editingItem.region_id || 'matriz'} onChange={e => setEditingItem({ ...editingItem, region_id: e.target.value })}><option value="matriz">Global / Matriz</option>{regions.filter(r => r.slug !== 'matriz').map(r => <option key={r.slug} value={r.slug}>{r.name}</option>)}</select></div><div><label className="text-xs font-bold text-slate-500">Saldo Inicial</label><input type="number" step="0.01" className="w-full p-3 border rounded-xl" value={editingItem.initial_balance || 0} onChange={e => setEditingItem({ ...editingItem, initial_balance: e.target.value })} /></div></>)}</div><div className="flex gap-3 mt-6"><button onClick={() => setShowEditModal(false)} className="flex-1 py-3 text-slate-500 font-bold hover:bg-slate-100 rounded-xl">Cancelar</button><button onClick={(e) => { e.currentTarget.disabled = true; e.currentTarget.innerText = 'Salvando...'; handleSaveEdit(); }} className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-500 disabled:opacity-50">Salvar Alterações</button></div></div></div>)
            }
            {showTransferModal && (<div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"><div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-2xl animate-in zoom-in-95"><h3 className="text-lg font-bold mb-4 text-slate-900 flex items-center gap-2"><ArrowRightLeft size={20} /> Transferência</h3><form onSubmit={handleTransfer} className="space-y-4"><div><label className="text-xs font-bold text-slate-500">De (Origem)</label><select className="w-full p-3 border rounded-xl" required onChange={e => setTransferData({ ...transferData, from: e.target.value })}><option value="">Selecione...</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name} (R$ {Number(a.balance).toFixed(2)})</option>)}</select></div><div><label className="text-xs font-bold text-slate-500">Para (Destino)</label><select className="w-full p-3 border rounded-xl" required onChange={e => setTransferData({ ...transferData, to: e.target.value })}><option value="">Selecione...</option>{accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}</select></div><div><label className="text-xs font-bold text-slate-500">Valor (R$)</label><input type="number" step="0.01" className="w-full p-3 border rounded-xl" required onChange={e => setTransferData({ ...transferData, amount: e.target.value })} /></div><button className="w-full py-3 bg-green-600 text-white font-bold rounded-xl hover:bg-green-500 mt-2">Confirmar</button><button type="button" onClick={() => setShowTransferModal(false)} className="w-full py-3 text-slate-500 font-bold hover:bg-slate-50 rounded-xl">Cancelar</button></form></div></div>)}
            {selectedTransaction && (
                <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] animate-in zoom-in-95 duration-200">
                        <div className="p-4 bg-slate-900 text-white flex justify-between items-center">
                            <h3 className="font-bold text-lg flex items-center gap-2"><Eye size={18} className="text-blue-400" /> Detalhes do Atendimento</h3>
                            <button onClick={() => setSelectedTransaction(null)} className="p-2 hover:bg-slate-700 rounded-full transition-colors"><X size={20} /></button>
                        </div>
                        <div className="overflow-y-auto p-5">
                            <div className="flex flex-col md:flex-row gap-5">
                                <div className="w-full md:w-1/2 flex flex-col gap-3">
                                    {selectedTransaction.photo_url ? (
                                        <>
                                            <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 shadow-sm h-full flex items-center justify-center">
                                                <img src={selectedTransaction.photo_url} alt="Comprovante" className="w-full h-auto object-cover max-h-80" />
                                            </div>
                                            <div className="flex gap-2">
                                                <button onClick={() => window.open(selectedTransaction.photo_url, '_blank')} className="flex-1 bg-slate-100 text-slate-700 py-2 rounded-lg font-bold text-xs hover:bg-slate-200 flex items-center justify-center gap-1">
                                                    <Maximize size={14} /> Ampliar
                                                </button>
                                                <button onClick={async () => {
                                                    try {
                                                        const response = await fetch(selectedTransaction.photo_url);
                                                        const blob = await response.blob();
                                                        const url = window.URL.createObjectURL(blob);
                                                        const a = document.createElement('a');
                                                        a.href = url;
                                                        a.download = `foto-volante-${selectedTransaction.id}.jpg`;
                                                        document.body.appendChild(a);
                                                        a.click();
                                                        a.remove();
                                                        window.URL.revokeObjectURL(url);
                                                    } catch(e) {
                                                        window.open(selectedTransaction.photo_url, '_blank');
                                                    }
                                                }} className="flex-1 bg-blue-50 text-blue-700 py-2 rounded-lg font-bold text-xs hover:bg-blue-100 flex items-center justify-center gap-1">
                                                    <Download size={14} /> Baixar
                                                </button>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="h-full min-h-[160px] bg-slate-50 rounded-xl flex flex-col items-center justify-center text-slate-400 border border-dashed border-slate-300">
                                            <Eye size={28} className="mb-2 opacity-50" />
                                            <span className="text-xs font-medium">Sem foto</span>
                                        </div>
                                    )}
                                </div>
                                <div className="w-full md:w-1/2 space-y-4">
                                    <div className="flex justify-between items-start border-b border-slate-100 pb-3">
                                        <div>
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-0.5">Veículo / Cliente</p>
                                            <p className="font-bold text-lg text-slate-900 leading-tight">{selectedTransaction.vehicle_model}</p>
                                            <p className="text-xs text-slate-500 font-medium">{selectedTransaction.customer_name}</p>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-0.5">Valor Bruto</p>
                                            <p className="font-bold text-lg text-emerald-600">R$ {Number((selectedTransaction.gross_amount || selectedTransaction.amount || 0) + (selectedTransaction.is_split_payment ? (selectedTransaction.gross_amount_2 || 0) : 0)).toFixed(2)}</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase">Cidade</p>
                                            <p className="font-semibold text-slate-700 text-sm truncate">{selectedTransaction.calendar_name || '-'}</p>
                                        </div>
                                        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase">Revestimento</p>
                                            <p className="font-semibold text-slate-700 text-sm truncate">{inventory.find(i => i.id === selectedTransaction.material_used_id)?.name || '-'}</p>
                                        </div>
                                        <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 col-span-2">
                                            <p className="text-[9px] font-bold text-slate-400 uppercase">Pagamento</p>
                                            <p className="font-semibold text-slate-700 text-sm capitalize">
                                                {selectedTransaction.is_split_payment 
                                                    ? `${selectedTransaction.payment_method} (R$ ${Number(selectedTransaction.gross_amount).toFixed(2)} em ${selectedTransaction.installments || 1}x) + ${selectedTransaction.payment_method_2} (R$ ${Number(selectedTransaction.gross_amount_2).toFixed(2)} em ${selectedTransaction.installments_2 || 1}x)` 
                                                    : `${selectedTransaction.payment_method} (${selectedTransaction.installments || 1}x)`}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3 pt-2">
                                        {selectedTransaction.net_amount && (
                                            <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 flex flex-col justify-center">
                                                <p className="text-[9px] font-bold text-blue-500 uppercase">Líquido (Empresa)</p>
                                                <p className="font-bold text-blue-700 text-base">R$ {Number(selectedTransaction.net_amount).toFixed(2)}</p>
                                            </div>
                                        )}
                                        <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100 flex flex-col justify-center">
                                            <p className="text-[9px] font-bold text-emerald-600 uppercase">Comissão Instalador</p>
                                            <p className="font-bold text-emerald-700 text-base">
                                                R$ {Number(selectedTransaction.commission_amount || 0).toFixed(2)}
                                                {selectedTransaction.user_id && (() => {
                                                    const inst = installers.find(i => i.id === selectedTransaction.user_id);
                                                    return inst ? <span className="text-[10px] text-emerald-600 font-normal block truncate">({inst.full_name || inst.name})</span> : null;
                                                })()}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="p-3 bg-slate-50 border-t border-slate-100 text-center">
                            <p className="text-[10px] text-slate-400 font-medium">Pressione <kbd className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600">ESC</kbd> para fechar ou <kbd className="bg-white border border-slate-200 px-1.5 py-0.5 rounded text-slate-600">Setas</kbd> para navegar</p>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL DE EXTRATO DE COMISSÕES DO INSTALADOR (Equipe) */}
            {selectedInstallerExtratoId && activeInstallerExtrato && (
                <div className="fixed inset-0 z-[65] flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden animate-in zoom-in-95 duration-200 border border-slate-200">
                        {/* Header */}
                        <div className="p-4 sm:p-5 bg-slate-900 text-white flex justify-between items-center border-b border-slate-800">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-2xl bg-blue-600/20 border border-blue-500/30 flex items-center justify-center text-blue-400">
                                    <Wallet size={20} />
                                </div>
                                <div>
                                    <h3 className="font-bold text-base sm:text-lg flex items-center gap-2">
                                        Extrato de Comissões
                                        <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                                            {activeInstallerExtrato.region_id || 'Regional'}
                                        </span>
                                    </h3>
                                    <p className="text-xs text-blue-400 font-medium">{activeInstallerExtrato.name}</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => { setSelectedInstallerExtratoId(null); setExtratoSearchQuery(''); }} 
                                className="p-2 hover:bg-slate-800 rounded-full text-slate-400 hover:text-white transition-colors"
                                title="Fechar"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="overflow-y-auto p-4 sm:p-6 space-y-5 bg-slate-50/50 flex-1">
                            {/* Period controls inside modal */}
                            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-3 bg-white p-3 rounded-2xl border border-slate-200 shadow-sm">
                                <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
                                    <button 
                                        onClick={() => setEquipeViewType('mensal')} 
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${equipeViewType === 'mensal' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                    >
                                        Mensal
                                    </button>
                                    <button 
                                        onClick={() => setEquipeViewType('semanal')} 
                                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${equipeViewType === 'semanal' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
                                    >
                                        Semanal
                                    </button>
                                </div>

                                {equipeViewType === 'semanal' ? (
                                    <div className="flex items-center gap-2">
                                        <button 
                                            onClick={() => { const d = new Date(equipeCurrentWeekDate); d.setDate(d.getDate() - 7); setEquipeCurrentWeekDate(d); }} 
                                            className="p-1.5 bg-slate-100 rounded-lg hover:bg-slate-200 text-slate-600"
                                        >
                                            <ChevronLeft size={16} />
                                        </button>
                                        <span className="text-xs font-bold text-slate-700 whitespace-nowrap">
                                            Semana {(() => {
                                                const current = new Date(equipeCurrentWeekDate);
                                                const day = current.getDay();
                                                const diff = current.getDate() - day + (day === 0 ? -6 : 1);
                                                const startW = new Date(current.setDate(diff));
                                                const endW = new Date(startW);
                                                endW.setDate(startW.getDate() + 6);
                                                return `${startW.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })} a ${endW.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}`;
                                            })()}
                                        </span>
                                        <button 
                                            onClick={() => { const d = new Date(equipeCurrentWeekDate); d.setDate(d.getDate() + 7); setEquipeCurrentWeekDate(d); }} 
                                            className="p-1.5 bg-slate-100 rounded-lg hover:bg-slate-200 text-slate-600"
                                        >
                                            <ChevronRight size={16} />
                                        </button>
                                    </div>
                                ) : (
                                    <span className="text-xs font-bold text-slate-600">
                                        Mês de referência: {selectedMonth.split('-')[1]}/{selectedMonth.split('-')[0]}
                                    </span>
                                )}
                            </div>

                            {/* Total Commission Card (Styled like the installer app /extrato) */}
                            <div className="bg-gradient-to-br from-green-600 via-emerald-600 to-teal-800 p-5 sm:p-6 rounded-3xl shadow-lg shadow-green-900/15 text-white relative overflow-hidden">
                                <div className="relative z-10">
                                    <p className="text-green-100 text-xs sm:text-sm font-medium mb-1 flex items-center gap-2">
                                        <Wallet size={16} />
                                        {equipeViewType === 'semanal' ? 'Comissões da Semana' : `Comissões em ${selectedMonth.split('-')[1]}/${selectedMonth.split('-')[0]}`}
                                    </p>
                                    <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                                        R$ {activeInstallerExtrato.total.toFixed(2)}
                                    </h2>
                                    <div className="flex flex-wrap items-center gap-3 mt-3">
                                        <span className="text-green-100 text-xs bg-white/15 backdrop-blur-sm px-2.5 py-1 rounded-full font-medium">
                                            {activeInstallerExtrato.count} serviços realizados
                                        </span>
                                        {activeInstallerExtrato.goalReached && (
                                            <span className="text-yellow-200 text-xs bg-yellow-400/20 border border-yellow-300/30 px-2.5 py-1 rounded-full font-bold flex items-center gap-1">
                                                🏆 Meta Atingida! {activeInstallerExtrato.bonusAmount > 0 ? `(+R$ ${activeInstallerExtrato.bonusAmount.toFixed(2)} bônus)` : ''}
                                            </span>
                                        )}
                                        <span className="text-green-200 text-xs opacity-90">
                                            Taxa padrão: R$ {activeInstallerExtrato.commissionRate.toFixed(2)}
                                        </span>
                                    </div>
                                </div>
                                <TrendingUp className="absolute right-3 bottom-2 text-white/10 pointer-events-none" size={100} />
                            </div>

                            {/* History Section Header & Search */}
                            <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 pt-2">
                                <h4 className="font-bold text-slate-700 text-xs uppercase tracking-wider flex items-center gap-2">
                                    <ListTodo size={16} className="text-blue-600" />
                                    {equipeViewType === 'semanal' ? 'Atendimentos da Semana' : 'Atendimentos do Mês'}
                                    <span className="text-slate-400 font-normal">({activeInstallerExtrato.appointments.length})</span>
                                </h4>
                                {activeInstallerExtrato.appointments.length > 3 && (
                                    <div className="relative">
                                        <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input 
                                            type="text" 
                                            placeholder="Buscar veículo ou cliente..."
                                            value={extratoSearchQuery}
                                            onChange={e => setExtratoSearchQuery(e.target.value)}
                                            className="pl-8 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs text-slate-700 focus:outline-none focus:border-blue-500 w-full sm:w-56"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* List of Appointments (Extrato) */}
                            <div className="space-y-3">
                                {activeInstallerExtrato.appointments.length === 0 ? (
                                    <div className="text-center py-12 border border-dashed border-slate-300 rounded-2xl bg-white p-6">
                                        <ListTodo size={32} className="mx-auto text-slate-300 mb-2" />
                                        <p className="text-slate-500 text-sm font-medium">Nenhum atendimento realizado neste período.</p>
                                        <p className="text-slate-400 text-xs mt-1">Conclua atendimentos ou altere a semana/mês selecionado.</p>
                                    </div>
                                ) : (
                                    activeInstallerExtrato.appointments
                                        .filter(app => {
                                            if (!extratoSearchQuery) return true;
                                            const q = extratoSearchQuery.toLowerCase();
                                            return (app.vehicle_model || '').toLowerCase().includes(q) ||
                                                   (app.customer_name || '').toLowerCase().includes(q) ||
                                                   (app.calendar_name || '').toLowerCase().includes(q);
                                        })
                                        .map(app => (
                                            <div 
                                                key={app.id} 
                                                className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm hover:border-slate-300 transition-all flex flex-col sm:flex-row justify-between sm:items-center gap-3 group"
                                            >
                                                <div className="space-y-1 min-w-0">
                                                    <div className="flex items-center gap-2 flex-wrap">
                                                        <p className="font-bold text-slate-900 text-sm">{app.vehicle_model || 'Veículo não informado'}</p>
                                                        <span className="text-[10px] text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full font-medium">
                                                            {app.customer_name || 'Cliente'}
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                                                        <span className="flex items-center gap-1">
                                                            <Calendar size={12} className="text-slate-400" />
                                                            {new Date(app.completed_at || app.appointment_at).toLocaleDateString('pt-BR')} às{' '}
                                                            {new Date(app.completed_at || app.appointment_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                        </span>
                                                        {app.calendar_name && (
                                                            <span>• {app.calendar_name}</span>
                                                        )}
                                                        {app.gross_amount && (
                                                            <span className="text-slate-400">• R$ {Number(app.gross_amount).toFixed(2)} ({app.payment_method || 'pgto'})</span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 shrink-0">
                                                    <div className="text-left sm:text-right">
                                                        <span className="block font-bold text-emerald-600 text-base">
                                                            + R$ {Number(app.finalCommission).toFixed(2)}
                                                        </span>
                                                        <div className="flex items-center gap-1.5 mt-0.5 justify-start sm:justify-end flex-wrap">
                                                            {app.isBonus && (
                                                                <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-bold border border-emerald-200">
                                                                    Bônus Meta (+R$ {Number(app.bonusCommission).toFixed(2)})
                                                                </span>
                                                            )}
                                                            {Number(app.baseCommission) !== Number(activeInstallerExtrato.commissionRate) && (
                                                                <span className="text-[10px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded-full font-bold border border-blue-200" title="Comissão personalizada para este atendimento">
                                                                    Ajustada
                                                                </span>
                                                            )}
                                                            <span className="text-[10px] text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full font-semibold">
                                                                Concluído
                                                            </span>
                                                        </div>
                                                    </div>

                                                    {/* Action buttons */}
                                                    <div className="flex items-center gap-1">
                                                        <button 
                                                            onClick={() => setSelectedTransaction(app)}
                                                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-100"
                                                            title="Ver detalhes / Foto"
                                                        >
                                                            <Eye size={16} />
                                                        </button>
                                                        <button 
                                                            onClick={() => openEditModal('appointment', app)}
                                                            className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-100"
                                                            title="Editar atendimento / Alterar comissão"
                                                        >
                                                            <Pencil size={16} />
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                )}
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 bg-white border-t border-slate-200 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
                            <span className="text-xs text-slate-500 font-medium flex items-center gap-1.5">
                                <Pencil size={13} className="text-blue-500 shrink-0" />
                                <span>Você pode alterar a comissão de cada atendimento clicando no ícone do lápis.</span>
                            </span>
                            <button 
                                onClick={() => { setSelectedInstallerExtratoId(null); setExtratoSearchQuery(''); }} 
                                className="px-5 py-2.5 bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs rounded-xl transition-colors shadow-sm"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {showBalanceLogsModal && (
                <div className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                    <div className="bg-white rounded-3xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200">
                        <div className="p-5 border-b border-slate-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="p-2 bg-blue-100 text-blue-700 rounded-xl"><History size={20} /></div>
                                <div>
                                    <h3 className="font-bold text-slate-900 text-base">Histórico de Saldos (Auditoria)</h3>
                                    <p className="text-xs text-slate-500">Saldo exato registrado após cada movimentação no banco</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <select
                                    value={balanceLogsAccountFilter}
                                    onChange={(e) => openBalanceLogsModal(e.target.value)}
                                    className="px-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium text-slate-700 outline-none"
                                >
                                    <option value="all">Todas as Contas</option>
                                    {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                </select>
                                <button onClick={() => setShowBalanceLogsModal(false)} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 rounded-xl"><X size={18} /></button>
                            </div>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            {balanceLogsLoading ? (
                                <div className="py-12 text-center text-slate-500 text-sm">Carregando histórico...</div>
                            ) : balanceLogs.length === 0 ? (
                                <div className="py-12 text-center text-slate-500 text-sm">Nenhuma movimentação registrada ainda.</div>
                            ) : (
                                <div className="overflow-x-auto">
                                    <table className="w-full text-xs text-left whitespace-nowrap">
                                        <thead className="bg-slate-50 text-slate-500 font-bold border-b border-slate-200">
                                            <tr>
                                                <th className="p-3">Data / Hora</th>
                                                <th className="p-3">Conta</th>
                                                <th className="p-3">Origem / Descrição</th>
                                                <th className="p-3 text-right">Movimentação</th>
                                                <th className="p-3 text-right">Saldo Após</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100">
                                            {balanceLogs.map(log => (
                                                <tr key={log.id} className="hover:bg-slate-50">
                                                    <td className="p-3 text-slate-500">
                                                        {new Date(log.created_at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}
                                                    </td>
                                                    <td className="p-3 font-semibold text-slate-700">{log.account_name || '-'}</td>
                                                    <td className="p-3 text-slate-700 max-w-[240px] truncate" title={log.description || ''}>
                                                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-slate-100 text-slate-500 mr-1.5">{log.source_table}</span>
                                                        {log.description || log.operation}
                                                    </td>
                                                    <td className={`p-3 text-right font-bold ${Number(log.delta) >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                                        {Number(log.delta) >= 0 ? '+' : '-'} R$ {Math.abs(Number(log.delta)).toFixed(2)}
                                                    </td>
                                                    <td className={`p-3 text-right font-extrabold ${Number(log.balance_after) < 0 ? 'text-red-600' : 'text-slate-900'}`}>
                                                        R$ {Number(log.balance_after).toFixed(2)}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end">
                            <button onClick={() => setShowBalanceLogsModal(false)} className="px-5 py-2 bg-slate-900 text-white text-xs font-bold rounded-xl hover:bg-slate-800">Fechar</button>
                        </div>
                    </div>
                </div>
            )}
        </div >
    );
}