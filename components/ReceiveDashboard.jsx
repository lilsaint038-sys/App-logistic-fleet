import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const ReceiveDashboard = () => {
  const [batchCode, setBatchCode] = useState('');
  const [assets, setAssets] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);

  // Fetch assets for batch
  const handleFetchBatch = async () => {
    if (!batchCode) {
      toast.error('Enter batch code');
      return;
    }

    try {
      const { data: batch } = await supabase
        .from('batches')
        .select('*')
        .eq('batch_code', batchCode.toUpperCase())
        .single();
      if (!batch) {
        toast.error('Batch not found');
        return;
      }

      const { data: batchAssets } = await supabase
        .from('batch_assets')
        .select(`
          id,
          asset_id,
          confirmed,
          confirmed_at,
          driver_name,
          driver_phone,
          driver_license,
          assets (
            id,
            asset_type,
            location_from,
            location_to,
            confirmed_at
          ),
          asset_vehicles (
            vehicle_id,
            vehicles (id, chassis_number, type, brand)
          )
        `)
        .eq('batch_id', batch.id);

      setAssets(batchAssets || []);
      toast.success(`Batch ${batchCode.toUpperCase()} fetched!`);
    } catch (err) {
      console.error(err);
      toast.error('Error fetching batch: ' + err.message);
    }
  };

  // Confirm asset received with 30min timer
  const handleConfirm = async (batchAssetId, asset_id) => {
    try {
      const now = new Date().toISOString();
      // Update batch_assets with confirmed_at
      await supabase
        .from('batch_assets')
        .update({
          confirmed: true,
          confirmed_at: now
        })
        .eq('id', batchAssetId);

      // Update asset status to Delivered (will auto-reset after 30min)
      await supabase
        .from('assets')
        .update({
          status: 'Delivered',
          confirmed_at: now
        })
        .eq('id', asset_id);

      // Update vehicles too
      const { data: batchAsset } = await supabase
        .from('batch_assets')
        .select('asset_vehicles(*, vehicles(id))')
        .eq('id', batchAssetId)
        .single();

      if (batchAsset?.asset_vehicles) {
        for (const av of batchAsset.asset_vehicles) {
          await supabase
            .from('vehicles')
            .update({ status: 'Delivered' })
            .eq('id', av.vehicles.id);
        }
      }

      setAssets(assets.filter(a => a.asset_id !== asset_id));
      toast.success('Asset confirmed! Available again in 30min.');
    } catch (err) {
      console.error(err);
      toast.error('Error confirming: ' + err.message);
    }
  };

  // Auto-poll for 30min expiry
  useEffect(() => {
    if (assets.length === 0) return;

    const checkExpiry = async () => {
      const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000).toISOString();

      // Reset expired batch_assets
      const { data: expiredAssets } = await supabase
        .from('batch_assets')
        .select('id, asset_id')
        .gte('confirmed_at', thirtyMinAgo)
        .eq('confirmed', true);

      if (expiredAssets?.length > 0) {
        for (const ba of expiredAssets) {
          // Reset batch_asset
          await supabase
            .from('batch_assets')
            .update({ confirmed: false, confirmed_at: null })
            .eq('id', ba.id);

          // Reset asset & vehicles
          await supabase
            .from('assets')
            .update({
              status: 'Available',
              confirmed_at: null
            })
            .eq('id', ba.asset_id);

          // Vehicles back to yard (find via asset_vehicles)
          const { data: avs } = await supabase
            .from('asset_vehicles')
            .select('vehicle_id')
            .eq('asset_id', ba.asset_id);

          if (avs) {
            for (const av of avs) {
              await supabase
                .from('vehicles')
                .update({ status: 'At Yard' })
                .eq('id', av.vehicle_id);
            }
          }
        }
        toast.info(`${expiredAssets.length} assets auto-reset to Available!`);
        // Re-fetch current batch
        handleFetchBatch();
      }
    };

    const interval = setInterval(checkExpiry, 60000); // Every min
    return () => clearInterval(interval);
  }, [assets, batchCode]);

  // Refresh page
  const handleRefresh = () => {
    setBatchCode('');
    setAssets([]);
    setRefreshKey(prev => prev + 1);
  };

  return (
    <div className="receive-dashboard" style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      <h2>Receive Dashboard</h2>

      {/* Inputs Section */}
      <div style={{
        background: '#f9f9f9',
        padding: '20px',
        borderRadius: '8px',
        marginBottom: '30px',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))',
        gap: '15px'
      }}>
        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>Batch Code:</label>
          <input
            type="text"
            placeholder="Enter BATCH CODE"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '5px',
              border: '1px solid #ddd',
              fontSize: '16px'
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: '10px', alignItems: 'end' }}>
          <button
            onClick={handleFetchBatch}
            style={{
              padding: '12px 30px',
              background: '#28a745',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              fontSize: '16px',
              fontWeight: 'bold',
              cursor: 'pointer',
              flex: 1
            }}
          >
            <b>Fetch Batch</b>
          </button>
          <button
            onClick={handleRefresh}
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
            <b>Refresh</b>
          </button>
        </div>
      </div>

      {/* Assets Table */}
      <div style={{ background: '#f0f8ff', padding: '20px', borderRadius: '8px' }}>
        <h3 style={{ marginTop: 0 }}>Batch Assets ({assets.length})</h3>
        <div style={{ overflowX: 'auto' }}>
          <table border="1" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '800px' }}>
            <thead>
              <tr style={{ backgroundColor: '#ddd' }}>
                <th style={{ padding: '12px' }}>S/N</th>
                <th style={{ padding: '12px' }}>Asset Type</th>
                <th style={{ padding: '12px' }}>Vehicles (Chassis)</th>
                <th style={{ padding: '12px' }}>Driver Info</th>
                <th style={{ padding: '12px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {assets.map((a, i) => (
                <tr key={i} style={{ borderBottom: '1px solid #eee' }}>
                  <td style={{ padding: '12px' }}>{i + 1}</td>
                  <td style={{ padding: '12px' }}>{a.assets?.asset_type || 'N/A'}</td>
                  <td style={{ padding: '12px' }}>
                    {a.asset_vehicles?.map(av => av.vehicles?.chassis_number || av.vehicle_id).join(', ') || 'N/A'}
                  </td>
                  <td style={{ padding: '12px' }}>
                    {a.driver_name} | {a.driver_phone} | {a.driver_license}
                  </td>
                  <td style={{ padding: '12px' }}>
                    <button
                      onClick={() => handleConfirm(a.id, a.asset_id)}
                      style={{
                        padding: '8px 16px',
                        background: '#28a745',
                        color: 'white',
                        border: 'none',
                        borderRadius: '4px',
                        fontWeight: 'bold',
                        cursor: 'pointer'
                      }}
                    >
                      <b>Confirm Received (30min → Available)</b>
                    </button>
                  </td>
                </tr>
              ))}
              {assets.length === 0 && (
                <tr>
                  <td colSpan="4" style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
                    Enter batch code above to fetch assets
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

export default ReceiveDashboard;

