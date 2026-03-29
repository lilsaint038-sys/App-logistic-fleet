import { supabase } from '../supabaseClient.js';

async function createPrimaryAdmin() {
  // Signup Primary Admin
  const { data: { user }, error: signupError } = await supabase.auth.signUp({
    email: "LILSAINT038@GMAIL.COM",
    password: "$$Elizabeth148$$"
  });

  if (signupError) {
    console.log("Signup error:", signupError.message);
    return;
  }

  // Insert profile linked to auth.users
  const { error: profileError } = await supabase.from("profiles").insert([
    {
      id: user.id,         // UUID from Supabase Auth
      full_name: "Primary Admin",
      role_id: 1,          // Primary Admin role
      approved: true
    }
  ]);

  if (profileError) console.log("Profile error:", profileError.message);
  else console.log("Primary Admin created successfully!");
}

// Run the function
createPrimaryAdmin();