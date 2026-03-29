import React, { useEffect, useState } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const HistoryView = () => {
  const [history, setHistory] = useState([]);

  const fetchHistory = async () => {
    try {
      const { data } = await supabase.from('history_logs').select('*').order('created_at', { ascending: false });
      setHistory(data || []);
      toast.info(`History updated (${data?.length || 0} records)`);
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch history');
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleRefresh = () => {
    fetchHistory();
  };

  return (
    <div className="history-dashboard" style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      <h2>History Logs</h2>

      {/* Controls */}
      <div style={{
        background: '#f9f9f9',
        padding: '20px',
        borderRadius: '8px',
        marginBottom: '30px',
        textAlign: 'center'
      }}>
        <button
          onClick={handleRefresh}
          style={{
            padding: '12px 30px',
            background: '#007bff',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            fontSize: '16px',
            fontWeight: 'bold',
            cursor: 'pointer'
          }}
        >
          <b>Refresh History</b>
        </button>
        <div style={{ marginTop: '10px', fontSize: '14px', color: '#666' }}>
          Showing {history.length} recent log entries
        </div>
      </div>

      {/* History Table */}
      <div style={{ background: '#f0f8ff', padding: '20px', borderRadius: '8px' }}>
        <h3 style={{ marginTop: 0 }}>Recent Activity</h3>
        <div style={{ overflowX: 'auto' }}>
          <table border="1" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '900px' }}>
            <thead>
              <tr style={{ backgroundColor: '#ddd' }}>
                <th style={{ padding: '12px', whiteSpace: 'nowrap' }}>Entity</th>
                <th style={{ padding: '12px' }}>Action</th>
                <th style={{ padding: '12px' }}>User</th>
                <th style={{ padding: '12px', whiteSpace: 'nowrap' }}>Timestamp</th>
                <th style={{ padding: '12px' }}>Details</th>
              </tr>
            </thead>
            <tbody>
              {history.map((h, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '12px' }}><strong>{h.entity}</strong></td>
                  <td style={{ padding: '12px' }}>
                    <span style={{
                      background: h.action === 'CREATE' ? '#d4edda' :
                        h.action === 'UPDATE' ? '#fff3cd' :
                          '#f8d7da',
                      padding: '4px 8px',
                      borderRadius: '12px',
                      fontSize: '12px',
                      fontWeight: 'bold'
                    }}>
                      {h.action}
                    </span>
                  </td>
                  <td style={{ padding: '12px' }}>{h.user_email}</td>
                  <td style={{ padding: '12px' }}>{new Date(h.created_at).toLocaleString()}</td>
                  <td style={{ padding: '12px' }}>{h.details}</td>
                </tr>
              ))}
              {history.length === 0 && (
                <tr>
                  <td colSpan="5" style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
                    No history logs available. Click Refresh to load recent activity.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <ToastContainer />
    </div>
  );
};

export default HistoryView;

