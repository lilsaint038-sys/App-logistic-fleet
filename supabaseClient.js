// src/supabaseClient.js
import { createClient } from '@supabase/supabase-js';

// Your Supabase URL
const SUPABASE_URL = 'https://bmtortzvlahzhlivtjih.supabase.co';

// Your Supabase anon/public key (do NOT expose the service_role key in frontend)
const SUPABASE_ANON_KEY = 'sb_publishable_euW1tuhw0ECUPb8a6or9Sg_U8SBW6Nf';


export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
