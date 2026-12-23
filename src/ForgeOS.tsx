import { useCallback, useEffect, useState } from 'react'
import { createClient, type Session, type User } from '@supabase/supabase-js'
import { Activity, Bot, CheckCircle2, CircleAlert, Code2, Database, Globe2, LayoutDashboard, LogOut, Mail, Plus, RefreshCw, ShieldCheck, Sparkles, Target, Workflow } from 'lucide-react'
import './forge.css'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://rizdvksbhfcjbbzxxjpc.supabase.co'
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_YE3goNNutyXf0KK4NCu3Jg_buz7_iHP'
const supabase = createClient(supabaseUrl, supabaseKey)

type Tab = 'Overview' | 'Agents' | 'Website Builder' | 'Prospects' | 'Workflows' | 'Approvals'
type Row = Record<string, any>
const tabs: { name: Tab; icon: typeof LayoutDashboard }[] = [
  { name: 'Overview', icon: LayoutDashboard }, { name: 'Agents', icon: Bot },
  { name: 'Website Builder', icon: Code2 }, { name: 'Prospects', icon: Target },
  { name: 'Workflows', icon: Workflow }, { name: 'Approvals', icon: ShieldCheck },
]

export default function ForgeOS() {
  const [session, setSession] = useState<Session | null>(null)
  const [email, setEmail] = useState('')
  const [tab, setTab] = useState<Tab>('Overview')
  const [workspace, setWorkspace] = useState<Row | null>(null)
  const [agents, setAgents] = useState<Row[]>([])
  const [sites, setSites] = useState<Row[]>([])
  const [prospects, setProspects] = useState<Row[]>([])
  const [workflows, setWorkflows] = useState<Row[]>([])
  const [approvals, setApprovals] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [agentName, setAgentName] = useState('')
  const [agentPurpose, setAgentPurpose] = useState('')
  const [agentInstructions, setAgentInstructions] = useState('')
  const [siteName, setSiteName] = useState('')
  const [siteBrief, setSiteBrief] = useState('')
  const [prospectName, setProspectName] = useState('')
  const [prospectWebsite, setProspectWebsite] = useState('')
  const [prospectIndustry, setProspectIndustry] = useState('')

  const loadWorkspace = useCallback(async (user: User) => {
    setBusy(true); setError('')
    try {
      const { error: profileError } = await supabase.from('profiles').upsert({
        id: user.id, display_name: user.user_metadata?.full_name || user.email?.split('@')[0] || 'FORGE User'
      }, { onConflict: 'id' })
      if (profileError) throw profileError
      let { data: ws, error: wsError } = await supabase.from('workspaces').select('*').eq('owner_id', user.id).maybeSingle()
      if (wsError) throw wsError
      if (!ws) {
        const created = await supabase.from('workspaces').insert({ owner_id: user.id, name: 'FORGE Workspace' }).select('*').single()
        if (created.error) throw created.error
        ws = created.data
      }
      setWorkspace(ws)
      const tables = ['agents', 'site_projects', 'prospects', 'workflows', 'approvals'] as const
      const results = await Promise.all(tables.map((table) => supabase.from(table).select('*').eq('workspace_id', ws.id).order('created_at', { ascending: false }).limit(50)))
      for (let i = 0; i < results.length; i++) {
        if (results[i].error) throw results[i].error
      }
      setAgents(results[0].data || []); setSites(results[1].data || [])
      setProspects(results[2].data || []); setWorkflows(results[3].data || [])
      setApprovals(results[4].data || [])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the FORGE workspace.')
    } finally { setBusy(false) }
  }, [])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      if (data.session?.user) void loadWorkspace(data.session.user)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (nextSession?.user) void loadWorkspace(nextSession.user)
      else { setWorkspace(null); setAgents([]); setSites([]); setProspects([]); setWorkflows([]); setApprovals([]) }
    })
    return () => listener.subscription.unsubscribe()
  }, [loadWorkspace])

  const signIn = async () => {
    if (!email.trim()) return
    setBusy(true); setError(''); setNotice('')
    const { error: authError } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin }
    })
    setBusy(false)
    if (authError) setError(authError.message)
    else setNotice('Sign-in link sent. Open the email on this device to enter FORGE.')
  }
  const refresh = () => { if (session?.user) void loadWorkspace(session.user) }
  const saveAgent = async () => {
    if (!session?.user || !workspace || !agentName.trim()) return
    setBusy(true); setError('')
    const { error: saveError } = await supabase.from('agents').insert({
      user_id: session.user.id, workspace_id: workspace.id, name: agentName.trim(),
      purpose: agentPurpose.trim(), instructions: agentInstructions.trim(),
      provider: 'not_configured', model: null, status: 'draft',
      configuration: { runtime_status: 'not_connected' }, tool_permissions: []
    })
    setBusy(false)
    if (saveError) setError(saveError.message)
    else { setAgentName(''); setAgentPurpose(''); setAgentInstructions(''); setNotice('Agent configuration saved. Execution is not enabled yet.'); refresh() }
  }
  const saveSite = async () => {
    if (!session?.user || !workspace || !siteName.trim()) return
    setBusy(true); setError('')
    const { error: saveError } = await supabase.from('site_projects').insert({
      user_id: session.user.id, workspace_id: workspace.id, name: siteName.trim(),
      brief: siteBrief.trim(), framework: 'html', generated_files: {},
      deployment_status: 'not_deployed'
    })
    setBusy(false)
    if (saveError) setError(saveError.message)
    else { setSiteName(''); setSiteBrief(''); setNotice('Website project saved. Code generation and publishing are not connected yet.'); refresh() }
  }
  const saveProspect = async () => {
    if (!session?.user || !workspace || !prospectName.trim()) return
    setBusy(true); setError('')
    const { error: saveError } = await supabase.from('prospects').insert({
      user_id: session.user.id, workspace_id: workspace.id, company_name: prospectName.trim(),
      website_url: prospectWebsite.trim() || null, industry: prospectIndustry.trim() || null,
      qualification_status: 'unreviewed', suppression_status: 'clear'
    })
    setBusy(false)
    if (saveError) setError(saveError.message)
    else { setProspectName(''); setProspectWebsite(''); setProspectIndustry(''); setNotice('Prospect saved to the private FORGE database.'); refresh() }
  }

  if (!session) return <section className="forge-shell">
    <div className="forge-login">
      <div className="forge-brand"><span className="forge-symbol">F</span><div><b>FORGE AI OS</b><small>AGENCY OPERATING SYSTEM</small></div></div>
      <div className="forge-login-copy"><span className="forge-kicker">PRIVATE OPERATING ENVIRONMENT</span><h2>Build. Orchestrate.<br/><em>Scale intelligently.</em></h2><p>Sign in to access your agents, website projects, prospect pipeline and operating workflows.</p></div>
      <label className="forge-label">Work email</label><input className="forge-input" type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@company.com"/>
      <button className="forge-primary" disabled={busy || !email.trim()} onClick={signIn}><Mail size={16}/> {busy ? 'Sending link…' : 'Send secure sign-in link'}</button>
      <p className="forge-muted">Passwordless sign-in. Your FORGE workspace is isolated from Helped Group data.</p>
      {notice && <div className="forge-notice"><CheckCircle2 size={15}/>{notice}</div>}
      {error && <div className="forge-error"><CircleAlert size={15}/>{error}</div>}
    </div>
  </section>

  return <section className="forge-shell">
    <header className="forge-header"><div className="forge-brand"><span className="forge-symbol">F</span><div><b>FORGE AI OS</b><small>AGENCY OPERATING SYSTEM</small></div></div><div className="forge-header-right"><span className="forge-secure"><i/> PRIVATE WORKSPACE</span><span className="forge-user">{session.user.email}</span><button className="forge-icon-btn" title="Refresh data" onClick={refresh}><RefreshCw size={16}/></button><button className="forge-icon-btn" title="Sign out" onClick={() => supabase.auth.signOut()}><LogOut size={16}/></button></div></header>
    <div className="forge-layout"><aside className="forge-sidebar"><span className="forge-side-label">OPERATIONS</span>{tabs.map(item => { const Icon = item.icon; return <button key={item.name} className={tab === item.name ? 'forge-tab active' : 'forge-tab'} onClick={() => setTab(item.name)}><Icon size={17}/>{item.name}</button> })}<div className="forge-side-foot"><Database size={16}/><span>FORGE database<br/><b>Connected</b></span></div></aside>
      <main className="forge-main"><div className="forge-page-head"><div><span className="forge-kicker">FORGE / WORKSPACE</span><h2>{tab === 'Overview' ? 'Operating command centre' : tab}</h2><p>One controlled environment for building and operating AI-powered services.</p></div><span className="forge-workspace-pill">{workspace?.name || 'FORGE Workspace'}</span></div>
      {notice && <div className="forge-notice"><CheckCircle2 size={15}/>{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
      {error && <div className="forge-error"><CircleAlert size={15}/>{error}</div>}
      {busy && <div className="forge-loading"><RefreshCw size={14}/> Syncing private workspace…</div>}
      {tab === 'Overview' && <>
        <div className="forge-stats"><article><Bot/><small>AGENT CONFIGURATIONS</small><strong>{agents.length}</strong></article><article><Globe2/><small>WEBSITE PROJECTS</small><strong>{sites.length}</strong></article><article><Target/><small>PROSPECT RECORDS</small><strong>{prospects.length}</strong></article><article><ShieldCheck/><small>PENDING APPROVALS</small><strong>{approvals.filter(a => a.status === 'pending').length}</strong></article></div>
        <div className="forge-grid"><article className="forge-panel forge-wide"><div className="forge-panel-head"><div><h3>Operating modules</h3><p>Core capabilities organised as independent work areas.</p></div><Activity size={18}/></div><div className="forge-module-grid">{tabs.slice(1).map((item, i) => {const Icon = item.icon; const desc = ['Design and configure purpose-built AI agents.','Create and manage website projects.','Maintain a researched, qualified prospect pipeline.','Build repeatable business processes.','Review actions before execution.'][i]; return <button key={item.name} className="forge-module" onClick={() => setTab(item.name)}><Icon size={20}/><b>{item.name}</b><span>{desc}</span></button>})}</div></article><article className="forge-panel"><div className="forge-panel-head"><div><h3>Execution status</h3><p>Current platform readiness.</p></div><Sparkles size={18}/></div><div className="forge-status-row"><i className="ok"/>Database and authentication<span>Connected</span></div><div className="forge-status-row"><i className="pending"/>AI model runtime<span>Not connected</span></div><div className="forge-status-row"><i className="pending"/>Website code generation<span>Not connected</span></div><div className="forge-status-row"><i className="pending"/>Cloud deployment<span>Not connected</span></div><p className="forge-footnote">The workspace stores real records. External execution is deliberately disabled until its providers are configured.</p></article></div>
      </>}
      {tab === 'Agents' && <div className="forge-grid"><article className="forge-panel"><div className="forge-panel-head"><div><h3>Configure an agent</h3><p>Define its role and operating instructions.</p></div><Bot/></div><label className="forge-label">Agent name</label><input className="forge-input" value={agentName} onChange={e=>setAgentName(e.target.value)} placeholder="e.g. Client Intake Agent"/><label className="forge-label">Purpose</label><input className="forge-input" value={agentPurpose} onChange={e=>setAgentPurpose(e.target.value)} placeholder="What business task should it handle?"/><label className="forge-label">Instructions</label><textarea className="forge-input forge-textarea" value={agentInstructions} onChange={e=>setAgentInstructions(e.target.value)} placeholder="Describe its responsibilities, boundaries and escalation rules."/><button className="forge-primary" disabled={busy || !agentName.trim()} onClick={saveAgent}><Plus size={16}/> Save agent configuration</button><p className="forge-footnote">Saving creates a real database record. It does not run an AI model or connect external tools yet.</p></article><article className="forge-panel"><div className="forge-panel-head"><div><h3>Your agents</h3><p>{agents.length} saved configurations.</p></div><Bot/></div>{agents.length ? agents.map(a=><div className="forge-record" key={a.id}><b>{a.name}</b><span>{a.purpose || 'Purpose not specified'}</span><small>{a.status.toUpperCase()} · RUNTIME NOT CONNECTED</small></div>) : <div className="forge-empty">No agent configurations yet.</div>}</article></div>}
      {tab === 'Website Builder' && <div className="forge-grid"><article className="forge-panel"><div className="forge-panel-head"><div><h3>Start a website project</h3><p>Capture the brief and requirements.</p></div><Code2/></div><label className="forge-label">Project name</label><input className="forge-input" value={siteName} onChange={e=>setSiteName(e.target.value)} placeholder="Client website or product name"/><label className="forge-label">Website brief</label><textarea className="forge-input forge-textarea" value={siteBrief} onChange={e=>setSiteBrief(e.target.value)} placeholder="Audience, purpose, pages, brand direction and required features."/><button className="forge-primary" disabled={busy || !siteName.trim()} onClick={saveSite}><Plus size={16}/> Save website project</button><p className="forge-footnote">This records the project brief. AI code generation, live preview and deployment are the next build stage.</p></article><article className="forge-panel"><div className="forge-panel-head"><div><h3>Website projects</h3><p>{sites.length} saved projects.</p></div><Globe2/></div>{sites.length ? sites.map(s=><div className="forge-record" key={s.id}><b>{s.name}</b><span>{s.brief || 'No brief added'}</span><small>{s.deployment_status.replaceAll('_',' ').toUpperCase()}</small></div>) : <div className="forge-empty">No website projects yet.</div>}</article></div>}
      {tab === 'Prospects' && <div className="forge-grid"><article className="forge-panel"><div className="forge-panel-head"><div><h3>Add a prospect</h3><p>Record a company for research and qualification.</p></div><Target/></div><label className="forge-label">Company name</label><input className="forge-input" value={prospectName} onChange={e=>setProspectName(e.target.value)} placeholder="Company name"/><label className="forge-label">Website</label><input className="forge-input" value={prospectWebsite} onChange={e=>setProspectWebsite(e.target.value)} placeholder="https://example.com"/><label className="forge-label">Industry</label><input className="forge-input" value={prospectIndustry} onChange={e=>setProspectIndustry(e.target.value)} placeholder="Industry"/><button className="forge-primary" disabled={busy || !prospectName.trim()} onClick={saveProspect}><Plus size={16}/> Save prospect</button><p className="forge-footnote">No contact is made automatically. Research and outreach require separate controls and approvals.</p></article><article className="forge-panel"><div className="forge-panel-head"><div><h3>Prospect pipeline</h3><p>{prospects.length} records in FORGE.</p></div><Target/></div>{prospects.length ? prospects.map(p=><div className="forge-record" key={p.id}><b>{p.company_name}</b><span>{p.website_url || 'Website not recorded'} · {p.industry || 'Industry not set'}</span><small>{p.qualification_status.toUpperCase()} · {p.suppression_status.toUpperCase()}</small></div>) : <div className="forge-empty">No prospect records yet.</div>}</article></div>}
      {tab === 'Workflows' && <article className="forge-panel"><div className="forge-panel-head"><div><h3>Workflow library</h3><p>Reusable processes and automation definitions.</p></div><Workflow/></div>{workflows.length ? workflows.map(w=><div className="forge-record" key={w.id}><b>{w.name}</b><span>{w.description || 'No description'}</span><small>{w.status.toUpperCase()}</small></div>) : <div className="forge-empty">No workflows saved. Workflow designer and execution engine are not connected yet.</div>}</article>}
      {tab === 'Approvals' && <article className="forge-panel"><div className="forge-panel-head"><div><h3>Approval queue</h3><p>Actions awaiting an explicit decision.</p></div><ShieldCheck/></div>{approvals.length ? approvals.map(a=><div className="forge-record" key={a.id}><b>{a.summary}</b><span>{a.action_type} · {a.target_table || 'General action'}</span><small>{a.status.toUpperCase()}</small></div>) : <div className="forge-empty">No pending approvals. External actions remain disabled by default.</div>}</article>}
      <div className="forge-footer"><span>FORGE AI OS · SEPARATE DATA ENVIRONMENT</span><span><CheckCircle2 size={13}/> OWNER-RESTRICTED ACCESS</span></div>
      </main>
    </div>
  </section>
}
