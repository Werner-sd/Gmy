import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  'https://hgktyzndyfftemiykgmf.supabase.co',
  'sb_publishable_d67UDyCEPqswJZjQ0-YCWg_flf3dCZv'
)

export default supabase