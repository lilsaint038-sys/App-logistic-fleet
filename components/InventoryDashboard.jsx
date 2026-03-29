import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Papa from 'papaparse';

const InventoryManager = () => {
  const [activeTab, setActiveTab] = useState('inventory'); // 'inventory' | 'assets'
  const [vesselName, setVesselName] = useState(localStorage.getItem('vesselName') || '');
  const [inboundYard, setInboundYard] = useState('');
  const [brand, setBrand] = useState(localStorage.getItem('brand') || '');
  const [category, setCategory] = useState('');
  const [chassisNumber, setChassisNumber] = useState('');
  const [inventoryList, setInventoryList] = useState([]);
  const [yards, setYards] = useState([]);
  const [brands, setBrands] = useState([]);
  const [allInventory, setAllInventory] = useState([]);
  const [allAssets, setAllAssets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [csvFileName, setCsvFileName] = useState('');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Yards
      const { data: loc } = await supabase.from('locations').select('name');
      setYards(loc?.map(l => l.name) || []);

      // Inventory
      const { data: inv } = await supabase.from('vehicles').select('*');
      setAllInventory(inv || []);
      const uniqueBrands = [...new Set(inv.map(v => v.brand?.toUpperCase()).filter(Boolean))];
      setBrands(uniqueBrands);

      // Assets
      const { data: assets } = await supabase.from('assets').select(`
        *,
        asset_vehicles (
          vehicle_id,
          vehicles (
            id,
            chassis_number,
            brand,
            category,
            status,
            asset_id,
            locations(name)
          )
        )
      `);
      setAllAssets(assets || []);
    } catch (err) {
      console.error(err);
      toast.error('Failed to fetch data');
    } finally {
      setLoading(false);
    }
  };

  // Retain vessel name and brand locally
  useEffect(() => localStorage.setItem('vesselName', vesselName), [vesselName]);
  useEffect(() => localStorage.setItem('brand', brand), [brand]);

  const handleAddInventory = () => {
    if (!vesselName || !inboundYard || !brand || !category || chassisNumber.length !== 17) {
      return toast.error('Fill all fields. Chassis number must be 17 characters.');
    }
    if (
      inventoryList.find(i => i.chassisNumber === chassisNumber) ||
      allInventory.find(v => v.chassis_number === chassisNumber)
    ) return toast.error('Duplicate chassis number!');
    setInventoryList(prev => [
      ...prev,
      { vesselName, inboundYard, brand, category, chassisNumber }
    ]);
    setInboundYard(''); setCategory(''); setChassisNumber('');
  };

  const handleRemoveInventory = (idx) => {
    setInventoryList(prev => prev.filter((_, i) => i !== idx));
  };

  const handleSaveInventory = async () => {
    if (!inventoryList.length) return toast.info('No inventory to save');
    try {
      const inserts = inventoryList.map(item => ({
        vessel_name: item.vesselName,
        inbound_location: item.inboundYard,
        brand: item.brand,
        category: item.category,
        chassis_number: item.chassisNumber,
        status: 'Available'
      }));
      const { error } = await supabase.from('vehicles').insert(inserts);
      if (error) throw error;
      toast.success(`${inventoryList.length} items saved!`);
      setInventoryList([]);
      fetchData();
    } catch (err) {
      console.error(err);
      toast.error('Failed to save inventory');
    }
  };

  const handleCSVUpload = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    setCsvFileName(file.name);
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        const rows = [];
        const errors = [];
        results.data.forEach((row, idx) => {
          const chassis = row['chassis_number']?.toUpperCase();
          if (!row.vessel_name || !row.inbound_location || !row.brand || !row.category || !chassis) {
            errors.push(`Row ${idx + 2}: Missing fields`);
          } else if (!/^[A-Za-z0-9]{17}$/.test(chassis)) {
            errors.push(`Row ${idx + 2}: Invalid chassis number`);
          } else if (inventoryList.find(i => i.chassisNumber === chassis) || allInventory.find(v => v.chassis_number === chassis)) {
            errors.push(`Row ${idx + 2}: Duplicate chassis number`);
          } else {
            rows.push({
              vesselName: row.vessel_name,
              inboundYard: row.inbound_location,
              brand: row.brand,
              category: row.category,
              chassisNumber: chassis
            });
          }
        });
        if (errors.length) toast.error(errors.join('\n'));
        if (rows.length) setInventoryList(prev => [...prev, ...rows]);
      }
    });
  };

  if (loading) return <div>Loading...</div>;

  return (
    <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '20px' }}>
      <h2>Inventory Manager</h2>

      {/* Tabs + Refresh */}
      <div style={{ marginBottom: '20px' }}>
        <button
          onClick={() => setActiveTab('inventory')}
          style={{ marginRight: '10px', padding: '10px 20px', background: activeTab === 'inventory' ? '#28a745' : '#6c757d', color: 'white', border: 'none', borderRadius: '5px' }}
        >Inventory List</button>
        <button
          onClick={() => setActiveTab('assets')}
          style={{ marginRight: '10px', padding: '10px 20px', background: activeTab === 'assets' ? '#28a745' : '#6c757d', color: 'white', border: 'none', borderRadius: '5px' }}
        >Asset List</button>
        <button
          onClick={fetchData}
          style={{ padding: '10px 20px', background: '#007bff', color: 'white', border: 'none', borderRadius: '5px' }}
        >🔄 Refresh</button>
      </div>

      {/* Inventory Form */}
      {activeTab === 'inventory' && (
        <div style={{
          display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))',
          gap: '15px', marginBottom: '20px', padding: '15px', background: '#f9f9f9', borderRadius: '8px'
        }}>
          <div><label>Vessel Name</label><input type="text" value={vesselName} onChange={e => setVesselName(e.target.value)} placeholder="Vessel" /></div>
          <div><label>Inbound Yard</label>
            <input type="text" value={inboundYard} onChange={e => setInboundYard(e.target.value)} placeholder="Yard" list="yard-options" />
            <datalist id="yard-options">{yards.map((y, i) => <option key={i} value={y} />)}</datalist>
          </div>
          <div><label>Brand</label><input type="text" value={brand} onChange={e => setBrand(e.target.value)} list="brand-options" placeholder="Brand" />
            <datalist id="brand-options">{brands.map((b, i) => <option key={i} value={b} />)}</datalist>
          </div>
          <div><label>Category</label>
            <select value={category} onChange={e => setCategory(e.target.value)}>
              <option value="">Select</option>
              <option value="TRACTOR HEAD">TRACTOR HEAD</option>
              <option value="SEMI TRAILER">SEMI TRAILER</option>
              <option value="TANKER">TANKER</option>
              <option value="TIPPER">TIPPER</option>
              <option value="OTHERS">OTHERS</option>
            </select>
          </div>
          <div><label>Chassis Number</label>
            <input type="text" value={chassisNumber} onChange={e => setChassisNumber(e.target.value.toUpperCase())} maxLength={17} placeholder="17-char" />
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: '10px' }}>
            <button onClick={handleAddInventory} style={{ background: '#007bff', color: 'white', padding: '10px', borderRadius: '6px', border: 'none' }}>Add</button>
            <button onClick={handleSaveInventory} style={{ background: '#28a745', color: 'white', padding: '10px', borderRadius: '6px', border: 'none' }}>Save Inventory</button>
            <label style={{ background: '#ffc107', color: 'black', padding: '6px', borderRadius: '5px', textAlign: 'center', cursor: 'pointer' }}>
              Upload CSV {csvFileName && `(${csvFileName})`}
              <input type="file" accept=".csv" onChange={handleCSVUpload} style={{ display: 'none' }} />
            </label>
          </div>

          {/* Inventory Table */}
          {inventoryList.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', gridColumn: '1/-1' }}>
              <thead style={{ background: '#f1f1f1' }}>
                <tr><th>Vessel</th><th>Yard</th><th>Brand</th><th>Category</th><th>Chassis #</th><th>Action</th></tr>
              </thead>
              <tbody>
                {inventoryList.map((item, idx) => (
                  <tr key={idx} style={{ textAlign: 'center', borderBottom: '1px solid #ddd' }}>
                    <td>{item.vesselName}</td>
                    <td>{item.inboundYard}</td>
                    <td>{item.brand}</td>
                    <td>{item.category}</td>
                    <td>{item.chassisNumber}</td>
                    <td>
                      <button onClick={() => handleRemoveInventory(idx)} style={{ background: '#dc3545', color: 'white', padding: '6px 12px', borderRadius: '5px', border: 'none' }}>Remove</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Asset List */}
      {activeTab === 'assets' && (
        <div>
          {allAssets.length === 0 ? <p>No assets found</p> :
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: '#f1f1f1' }}>
                <tr><th>ID</th><th>Type</th><th>Chassis IDs</th><th>Vehicles</th><th>Status</th></tr>
              </thead>
              <tbody>
                {allAssets.map(asset => (
                  <tr key={asset.id} style={{ textAlign: 'center', borderBottom: '1px solid #ddd' }}>
                    <td>{asset.id}</td>
                    <td>{asset.asset_type}</td>
                    <td>{asset.chassis_ids}</td>
                    <td>{asset.asset_vehicles?.map(av => (
                      <div key={av.vehicle_id}>{av.vehicles?.chassis_number || av.vehicle_id} ({av.vehicles?.status})</div>
                    )) || 'N/A'}</td>
                    <td>{asset.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          }
        </div>
      )}

      <ToastContainer position="top-right" autoClose={3000} />
    </div>
  );
};

export default InventoryManager;