import { createClient, type User } from '@supabase/supabase-js'
const env = (import.meta as ImportMeta & { env?: Record<string, string | undefined> }).env
const url = env?.VITE_SUPABASE_URL || 'https://rizdvksbhfcjbbzxxjpc.supabase.co'
const key = env?.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_YE3goNNutyXf0KK4NCu3Jg_buz7_iHP'
export const forge = createClient(url, key)
export async function getOrCreateWorkspace(user: User) {
 const p = await forge.from('profiles').upsert({id:user.id,display_name:user.user_metadata?.full_name || user.email?.split('@')[0] || 'Helped Group user'},{onConflict:'id'})
 if(p.error) throw p.error
 const w = await forge.from('workspaces').select('id,name').eq('owner_id',user.id).maybeSingle()
 if(w.error) throw w.error
 if(w.data) return w.data
 const c = await forge.from('workspaces').insert({owner_id:user.id,name:'Helped Group AI Agency'}).select('id,name').single()
 if(c.error) throw c.error
 return c.data
}
export async function loadAgencyData(workspaceId:string) {
 const [p,s,m] = await Promise.all([
  forge.from('prospects').select('*').eq('workspace_id',workspaceId).order('created_at',{ascending:false}),
  forge.from('site_projects').select('*').eq('workspace_id',workspaceId).order('created_at',{ascending:false}),
  forge.from('outreach_messages').select('*').eq('workspace_id',workspaceId).order('created_at',{ascending:false})
 ])
 for(const x of [p,s,m]) if(x.error) throw x.error
 return {
  prospects:(p.data||[]).map(x=>({id:x.id,name:x.company_name,website:x.website_url||'',industry:x.industry||'',status:x.qualification_status==='qualified'?'Qualified':x.qualification_status==='disqualified'?'Not a fit':'Needs review',email:x.email||''})),
  sites:s.data||[],
  drafts:(m.data||[]).map(x=>({id:x.id,company:x.recipient,email:x.recipient,subject:x.subject||'',body:x.body,status:x.status==='pending_approval'?'Needs approval':x.status==='approved'?'Approved for manual review':x.status}))
 }
}
