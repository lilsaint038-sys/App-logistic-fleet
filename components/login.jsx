import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '../supabaseClient';
import { toast } from 'react-toastify';

const Login = ({ onLogin }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const navigate = useNavigate();

  const handleLogin = async () => {
    if (!email || !password) {
      toast.error('Email and password are required');
      return;
    }

    setIsLoading(true);
    const emailToAuth = email.trim();
    
    try {
      // 1. Authenticate with Supabase Auth (handles case-sensitivity, hashing, etc.)
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: emailToAuth,
        password: password,
      });

      if (authError) {
        // If login fails, provide clear feedback
        toast.error(`Login failed: ${authError.message}`);
        setIsLoading(false);
        return;
      }

      const authUser = authData.user;
      if (!authUser) {
        toast.error('User not found after authentication');
        setIsLoading(false);
        return;
      }

      // 2. Fetch profile from 'profiles' (used by createAdmin.js) or 'users' table
      // We try 'profiles' first since createAdmin.js uses it.
      let { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .single();

      // Fallback to 'users' table if not in 'profiles'
      if (!profile || profileError) {
        const { data: userData, error: userError } = await supabase
          .from('users')
          .select('*')
          .eq('email', emailToAuth.toUpperCase()) // Try uppercase match for 'users' table
          .single();
        
        if (!userData) {
          const { data: userData2 } = await supabase
            .from('users')
            .select('*')
            .eq('email', emailToAuth) // Try original case match
            .single();
          profile = userData2;
        } else {
          profile = userData;
        }
      }

      if (!profile) {
        toast.error('User profile not found in database');
        setIsLoading(false);
        return;
      }

      // 3. Check if approved
      if (!profile.approved) {
        toast.error('Your account is not yet approved by Admin');
        setIsLoading(false);
        return;
      }

      // 4. Finalize login
      // Add email to profile if it's missing (profiles table often doesn't have it)
      const userToStore = { ...profile, email: authUser.email };
      
      localStorage.setItem('user', JSON.stringify(userToStore));
      if (onLogin) onLogin(userToStore);

      toast.success(`Welcome ${userToStore.full_name || 'USER'}!`);
      navigate('/inventory');

    } catch (err) {
      console.error(err);
      toast.error('An unexpected error occurred during login');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-container">
      <h2>Fleet Management Login</h2>
      <input
        type="text"
        placeholder="Email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        disabled={isLoading}
      />
      <input
        type="password"
        placeholder="Password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        disabled={isLoading}
      />
      <button onClick={handleLogin} disabled={isLoading}>
        {isLoading ? 'Logging in...' : 'Login'}
      </button>
    </div>
  );
};

export default Login;
