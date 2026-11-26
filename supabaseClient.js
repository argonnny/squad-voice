import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://bhwufbqfpcbuznosxwoy.supabase.co'
const supabaseKey = 'sb_publishable_HIK6qv6jAMdVw0yIr3Ugow_ywM8qVAk'

export const supabase = createClient(supabaseUrl, supabaseKey)
