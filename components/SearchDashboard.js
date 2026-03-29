import React, { useState } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const SearchDashboard = () => {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);

  const handleSearch = async () => {
    if (query.length < 5) {
      toast.error('Enter last 5 digits of chassis');
      return;
    }

    try {
      const { data } = await supabase.rpc('search_by_chassis', { last5: query.toUpperCase() });
      setResults(data || []);
      if (!data.length) toast.info('No results found');
    } catch (err) {
      console.error(err);
      toast.error('Search failed: ' + err.message);
    }
  };

  const handleClear = () => {
    setQuery('');
    setResults([]);
  };

  return (
    <div className="search-dashboard" style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      <h2>Search Vehicles / Assets / Batches</h2>

      {/* Search Section */}
      <div style={{
        background: '#f9f9f9',
        padding: '20px',
        borderRadius: '8px',
        marginBottom: '30px',
        display: 'grid',
        gridTemplateColumns: '1fr auto auto',
        gap: '15px',
        alignItems: 'end'
      }}>
        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>Last 5 Chassis Digits:</label>
          <input
            type="text"
            placeholder="Enter LAST 5 CHASSIS DIGITS"
            value={query}
            onChange={(e) => setQuery(e.target.value.toUpperCase())}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '5px',
              border: '1px solid #ddd',
              fontSize: '16px',
              textTransform: 'uppercase'
            }}
          />
        </div>
        <button
          onClick={handleSearch}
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
          <b>Search</b>
        </button>
        <button
          onClick={handleClear}
          style={{
            padding: '12px 30px',
            background: '#6c757d',
            color: 'white',
            border: 'none',
            borderRadius: '5px',
            fontSize: '16px',
            fontWeight: 'bold',
            cursor: 'pointer'
          }}
        >
          <b>Clear</b>
        </button>
      </div>

      {/* Results Table */}
      <div style={{ background: '#f0f8ff', padding: '20px', borderRadius: '8px' }}>
        <h3 style={{ marginTop: 0 }}>Search Results ({results.length})</h3>
        <div style={{ overflowX: 'auto' }}>
          <table border="1" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '1000px' }}>
            <thead>
              <tr style={{ backgroundColor: '#ddd' }}>
                <th style={{ padding: '12px', whiteSpace: 'nowrap' }}>Chassis</th>
                <th style={{ padding: '12px' }}>Vehicle Type</th>
                <th style={{ padding: '12px' }}>Brand</th>
                <th style={{ padding: '12px' }}>Asset Type</th>
                <th style={{ padding: '12px' }}>Batch Code</th>
                <th style={{ padding: '12px' }}>Status</th>
                <th style={{ padding: '12px' }}>Location</th>
                <th style={{ padding: '12px' }}>Driver</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '12px' }}>{r.chassis_number}</td>
                  <td style={{ padding: '12px' }}>{r.vehicle_type}</td>
                  <td style={{ padding: '12px' }}>{r.brand}</td>
                  <td style={{ padding: '12px' }}>{r.asset_type}</td>
                  <td style={{ padding: '12px' }}>{r.batch_code}</td>
                  <td style={{ padding: '12px' }}>{r.status}</td>
                  <td style={{ padding: '12px' }}>{r.location}</td>
                  <td style={{ padding: '12px' }}>
                    {r.driver_name ? `${r.driver_name}<br/><small>${r.driver_phone}</small>` : 'N/A'}
                  </td>
                </tr>
              ))}
              {results.length === 0 && (
                <tr>
                  <td colSpan="8" style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
                    Search by entering last 5 chassis digits above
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

export default SearchDashboard;

