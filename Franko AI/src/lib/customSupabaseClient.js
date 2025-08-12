import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://dtqbtlhguhhovtdimpmq.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImR0cWJ0bGhndWhob3Z0ZGltcG1xIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTE4NzY1MDEsImV4cCI6MjA2NzQ1MjUwMX0.04BnoOgypuufIhoOkKRQ07KT7Vy4hrQ9O_wcYE_dzKg';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);