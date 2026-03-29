import { useState } from "react";
import { supabase } from "../supabaseClient";
import DispatchDashboard from './components/DispatchDashboard';


function App() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [user, setUser] = useState(null); // track logged-in user

  const handleSignUp = async () => {
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
    });

    if (error) {
      alert(error.message);
    } else {
      alert("Signup successful! Please login.");
    }
  };

  const handleLogin = async () => {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      alert(error.message);
    } else {
      alert("Login successful!");
      setUser(data.user); // store logged-in user
    }
  };

  return (
    <div style={{ padding: "20px" }}>
      {!user ? (
        <>
          <h1>Logistics System Auth</h1>

          <input
            type="email"
            placeholder="Email"
            onChange={(e) => setEmail(e.target.value)}
          />
          <br /><br />

          <input
            type="password"
            placeholder="Password"
            onChange={(e) => setPassword(e.target.value)}
          />
          <br /><br />

          <button onClick={handleSignUp}>Sign Up</button>
          <button onClick={handleLogin}>Login</button>
        </>
      ) : (
        <DispatchDashboard user={user} />
      )}
    </div>
  );
}

export default App;