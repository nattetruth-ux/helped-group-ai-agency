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

export async function migrateLegacyLocalData(userId:string, workspaceId:string) {
 const read = (key:string) => { try { const raw=localStorage.getItem(key); return raw ? JSON.parse(raw) : null } catch { return null } }
 const [ep,em,es] = await Promise.all([
  forge.from('prospects').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId),
  forge.from('outreach_messages').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId),
  forge.from('site_projects').select('id',{count:'exact',head:true}).eq('workspace_id',workspaceId)
 ])
 for (const result of [ep,em,es]) if(result.error) throw result.error
 const oldP=read('hg-agency-prospects'), oldM=read('hg-agency-drafts'), oldS=read('hg-agency-preview')
 let migrated=0
 if((ep.count||0)===0 && Array.isArray(oldP) && oldP.length) {
  const rows=oldP.filter(x=>x && typeof x.name==='string' && x.name.trim()).map(x=>({user_id:userId,workspace_id:workspaceId,company_name:x.name,website_url:x.website||null,industry:x.industry||null,email:x.email||null,qualification_status:x.status==='Qualified'?'qualified':x.status==='Not a fit'?'disqualified':'needs_review',suppression_status:'clear'}))
  if(rows.length){const r=await forge.from('prospects').insert(rows);if(r.error)throw r.error;migrated+=rows.length}
 }
 if((em.count||0)===0 && Array.isArray(oldM) && oldM.length) {
  const rows=oldM.filter(x=>x && typeof x.email==='string' && typeof x.body==='string').map(x=>({user_id:userId,workspace_id:workspaceId,channel:'email',recipient:x.email,subject:x.subject||('A practical growth opportunity for '+(x.company||'prospect')),body:x.body,status:x.status==='Approved for manual review'?'approved':'pending_approval'}))
  if(rows.length){const r=await forge.from('outreach_messages').insert(rows);if(r.error)throw r.error;migrated+=rows.length}
 }
 if((es.count||0)===0 && oldS && typeof oldS.business==='string') {
  const r=await forge.from('site_projects').insert({user_id:userId,workspace_id:workspaceId,name:oldS.business,brief:(oldS.industry||'')+' | '+(oldS.offer||''),framework:'html',generated_files:{},deployment_status:'not_deployed'})
  if(r.error)throw r.error;migrated++
 }
 return migrated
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
  drafts:(m.data||[]).map(x=>({id:x.id,company:x.subject?.replace(/^A practical growth opportunity for /,'')||x.recipient,email:x.recipient,subject:x.subject||'',body:x.body,status:x.status==='pending_approval'?'Needs approval':x.status==='approved'?'Approved for manual review':x.status}))
 }
}
