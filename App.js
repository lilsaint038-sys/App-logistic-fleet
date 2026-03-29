import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import logo from './logo.svg';
import './App.css';
import InventoryDashboard from './components/InventoryDashboard';
import DispatchDashboard from './components/DispatchDashboard';
import ReceiveDashboard from './components/ReceiveDashboard';
import SearchDashboard from './components/SearchDashboard';
import HistoryView from './components/HistoryView';
import Login from './components/login';
import { supabase } from './supabaseClient';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const App = () => {
    const [user, setUser] = useState(null); // current logged-in user
    const navigate = useNavigate();
    const location = useLocation();

    // Check for logged-in user on mount
    useEffect(() => {
        const storedUser = localStorage.getItem('user');
        if (storedUser) {
            setUser(JSON.parse(storedUser));
        }
    }, []);

    // Logout
    const handleLogout = () => {
        setUser(null);
        localStorage.removeItem('user');
        navigate('/login');
    };

    // Menu
    const renderMenu = () => {
        if (!user) return null;
        const role = user.role_id === 1 ? 'Primary Admin' : user.role_id === 2 ? 'Admin' : 'User';
        return (
            <div style={{ marginBottom: '20px' }}>
                <b>Role: {role}</b> |
                <button onClick={() => navigate('/inventory')}><b>Inventory</b></button>
                <button onClick={() => navigate('/dispatch')}><b>Dispatch</b></button>
                <button onClick={() => navigate('/receive')}><b>Receive</b></button>
                <button onClick={() => navigate('/search')}><b>Search</b></button>
                <button onClick={() => navigate('/history')}><b>History</b></button>
                <button onClick={handleLogout}><b>Logout</b></button>
            </div>
        );
    };

    return (
        <div className="App">
            <header className="App-header">
                <img src={logo} className="App-logo" alt="logo" />
                <p style={{ margin: '0 20px', fontSize: '18px' }}>
                    Edit <code>src/App.js</code> and save to reload.
                </p>
                <a
                    className="App-link"
                    href="https://reactjs.org"
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{ fontSize: '18px' }}
                >
                    Learn React
                </a>
            </header>
            <div style={{ padding: '20px' }}>
                {renderMenu()}
                <Routes>
                    <Route path="/login" element={!user ? <Login onLogin={setUser} /> : <Navigate to="/inventory" />} />
                    <Route path="/inventory" element={user ? <InventoryDashboard user={user} /> : <Navigate to="/login" />} />
                    <Route path="/dispatch" element={user ? <DispatchDashboard user={user} /> : <Navigate to="/login" />} />
                    <Route path="/receive" element={user ? <ReceiveDashboard user={user} /> : <Navigate to="/login" />} />
                    <Route path="/search" element={user ? <SearchDashboard user={user} /> : <Navigate to="/login" />} />
                    <Route path="/history" element={user ? <HistoryView user={user} /> : <Navigate to="/login" />} />
                    <Route path="/" element={<Navigate to={user ? "/inventory" : "/login"} />} />
                </Routes>
            </div>
            <ToastContainer />
        </div>
    );
};

export default App;
