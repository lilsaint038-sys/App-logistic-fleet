import React, { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';

const RECEIVE_RESET_DELAY_MS = 30 * 60 * 1000;

const normalizeStatus = (value) => (value || '').toString().trim().toUpperCase();

const formatStatus = (value) => {
  const raw = (value || '').toString().trim();
  if (!raw) return 'N/A';
  return raw
    .replace(/_/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (char) => char.toUpperCase());
};

const getResetStorageKey = (assetId) => `receive_reset_${assetId}`;

const ReceiveDashboard = ({ session, user }) => {
  const [receiverCode, setReceiverCode] = useState('');
  const [batchCode, setBatchCode] = useState('');
  const [batch, setBatch] = useState(null);
  const [assetRows, setAssetRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [processingAssetId, setProcessingAssetId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const resetTimersRef = useRef({});

  const resolvedUser = session?.user || user || null;
  const userEmail = resolvedUser?.email || 'system';

  const writeAuditLog = async ({ action, entityType, entityId, metadata = {} }) => {
    try {
      const payload = {
        action,
        entity_type: entityType,
        entity_id: entityId,
        performed_by: userEmail,
        user_email: userEmail,
        timestamp: new Date().toISOString(),
        metadata,
        details: metadata
      };

      const { error } = await supabase.from('audit_logs').insert(payload);
      if (error) {
        console.error('Audit log insert failed:', error);
      }
    } catch (auditError) {
      console.error('Unexpected audit log failure:', auditError);
    }
  };

  const clearScheduledReset = (assetId) => {
    if (resetTimersRef.current[assetId]) {
      window.clearTimeout(resetTimersRef.current[assetId]);
      delete resetTimersRef.current[assetId];
    }
    localStorage.removeItem(getResetStorageKey(assetId));
  };

  const fetchBatchAssets = async (batchRecord) => {
    if (!batchRecord?.id) {
      setAssetRows([]);
      return;
    }

    const { data: batchAssetLinks, error: batchAssetsError } = await supabase
      .from('batch_assets')
      .select('asset_id')
      .eq('batch_id', batchRecord.id);

    if (batchAssetsError) {
      throw batchAssetsError;
    }

    const assetIds = [...new Set((batchAssetLinks || []).map((item) => item.asset_id).filter(Boolean))];

    if (!assetIds.length) {
      setAssetRows([]);
      return;
    }

    const { data: assetsData, error: assetsError } = await supabase
      .from('assets')
      .select('id, asset_code, asset_type, status, driver_name, driver_phone, location_id')
      .in('id', assetIds);

    if (assetsError) {
      throw assetsError;
    }

    const { data: assetVehicleLinks, error: assetVehiclesError } = await supabase
      .from('asset_vehicles')
      .select('asset_id, vehicle_id')
      .in('asset_id', assetIds);

    if (assetVehiclesError) {
      throw assetVehiclesError;
    }

    const vehicleIds = [...new Set((assetVehicleLinks || []).map((item) => item.vehicle_id).filter(Boolean))];

    let vehiclesData = [];
    if (vehicleIds.length) {
      const { data: fetchedVehicles, error: vehiclesError } = await supabase
        .from('vehicles')
        .select('id, chassis_number, brand, category, type, location, location_id, status, asset_id')
        .in('id', vehicleIds);

      if (vehiclesError) {
        throw vehiclesError;
      }

      vehiclesData = fetchedVehicles || [];
    }

    const vehiclesById = new Map((vehiclesData || []).map((vehicle) => [vehicle.id, vehicle]));
    const vehiclesByAssetId = new Map();

    (assetVehicleLinks || []).forEach((link) => {
      const existing = vehiclesByAssetId.get(link.asset_id) || [];
      const vehicle = vehiclesById.get(link.vehicle_id);
      if (vehicle) {
        existing.push(vehicle);
      }
      vehiclesByAssetId.set(link.asset_id, existing);
    });

    const composedRows = (assetsData || [])
      .map((asset) => ({
        ...asset,
        vehicles: vehiclesByAssetId.get(asset.id) || []
      }))
      .sort((a, b) => {
        const aCode = a.asset_code || '';
        const bCode = b.asset_code || '';
        return aCode.localeCompare(bCode);
      });

    setAssetRows(composedRows);
  };

  const handleFetchBatch = async () => {
    const trimmedReceiverCode = receiverCode.trim().toUpperCase();
    const trimmedBatchCode = batchCode.trim().toUpperCase();

    if (!trimmedReceiverCode && !trimmedBatchCode) {
      toast.error('Enter receiver code or batch code');
      return;
    }

    try {
      setLoading(true);
      setBatch(null);
      setAssetRows([]);

      let query = supabase
        .from('batches')
        .select('id, batch_code, receiver_code, origin, destination, location_from, location_to, status, created_at');

      if (trimmedReceiverCode) {
        query = query.eq('receiver_code', trimmedReceiverCode);
      } else {
        query = query.eq('batch_code', trimmedBatchCode);
      }

      const { data, error } = await query.order('created_at', { ascending: false }).limit(1);

      if (error) {
        throw error;
      }

      const batchRecord = data?.[0];

      if (!batchRecord) {
        toast.error('Batch not found');
        return;
      }

      setBatch(batchRecord);
      await fetchBatchAssets(batchRecord);

      toast.success(
        trimmedReceiverCode
          ? `Batch ${batchRecord.batch_code || ''} fetched by receiver code`
          : `Batch ${batchRecord.batch_code || trimmedBatchCode} fetched`
      );
    } catch (err) {
      console.error(err);
      toast.error('Error fetching batch: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const runAvailabilityReset = async (assetId, vehicleIds = [], currentBatch = null) => {
    try {
      const { error: assetError } = await supabase
        .from('assets')
        .update({ status: 'AVAILABLE' })
        .eq('id', assetId);

      if (assetError) {
        throw assetError;
      }

      if (vehicleIds.length) {
        const { error: vehicleError } = await supabase
          .from('vehicles')
          .update({ status: 'AVAILABLE', asset_id: null })
          .in('id', vehicleIds);

        if (vehicleError) {
          throw vehicleError;
        }
      }

      clearScheduledReset(assetId);

      await writeAuditLog({
        action: 'AUTO_RESET_AVAILABLE',
        entityType: 'asset',
        entityId: assetId,
        metadata: {
          vehicle_ids: vehicleIds
        }
      });

      if (currentBatch?.id) {
        await fetchBatchAssets(currentBatch);
      }
    } catch (resetError) {
      console.error('Availability reset failed:', resetError);
    }
  };

  const scheduleAvailabilityReset = (assetId, vehicleIds = [], currentBatch = null) => {
    clearScheduledReset(assetId);

    const executeAt = Date.now() + RECEIVE_RESET_DELAY_MS;

    localStorage.setItem(
      getResetStorageKey(assetId),
      JSON.stringify({
        assetId,
        vehicleIds,
        executeAt
      })
    );

    resetTimersRef.current[assetId] = window.setTimeout(() => {
      runAvailabilityReset(assetId, vehicleIds, currentBatch);
    }, RECEIVE_RESET_DELAY_MS);
  };

  const handleConfirmReceive = async (assetId, sendToBusinessUnit) => {
    const selectedAsset = assetRows.find((item) => item.id === assetId);

    if (!selectedAsset) {
      toast.error('Asset not found');
      return;
    }

    const currentStatus = normalizeStatus(selectedAsset.status);
    if (currentStatus === 'LOCKED' || currentStatus === 'COMPLETED') {
      toast.error('Asset already confirmed');
      return;
    }

    try {
      setProcessingAssetId(assetId);

      const vehicleIds = (selectedAsset.vehicles || []).map((vehicle) => vehicle.id).filter(Boolean);
      const assetStatus = sendToBusinessUnit ? 'LOCKED' : 'COMPLETED';
      const vehicleStatus = sendToBusinessUnit ? 'LOCKED' : 'COMPLETED';

      const { error: assetUpdateError } = await supabase
        .from('assets')
        .update({ status: assetStatus })
        .eq('id', assetId);

      if (assetUpdateError) {
        throw assetUpdateError;
      }

      if (vehicleIds.length) {
        const { error: vehicleUpdateError } = await supabase
          .from('vehicles')
          .update({
            status: vehicleStatus,
            asset_id: sendToBusinessUnit ? assetId : null
          })
          .in('id', vehicleIds);

        if (vehicleUpdateError) {
          throw vehicleUpdateError;
        }
      }

      await writeAuditLog({
        action: sendToBusinessUnit ? 'RECEIVE_LOCK' : 'RECEIVE_COMPLETE',
        entityType: 'asset',
        entityId: assetId,
        metadata: {
          batch_id: batch?.id,
          batch_code: batch?.batch_code,
          receiver_code: batch?.receiver_code,
          send_to_business_unit: sendToBusinessUnit,
          vehicle_ids: vehicleIds
        }
      });

      if (sendToBusinessUnit) {
        clearScheduledReset(assetId);
      } else {
        scheduleAvailabilityReset(assetId, vehicleIds, batch);
      }

      const updatedRows = assetRows.map((row) =>
        row.id === assetId
          ? {
            ...row,
            status: assetStatus,
            vehicles: (row.vehicles || []).map((vehicle) => ({
              ...vehicle,
              status: vehicleStatus,
              asset_id: sendToBusinessUnit ? assetId : null
            }))
          }
          : row
      );

      setAssetRows(updatedRows);
      toast.success(sendToBusinessUnit ? 'Asset locked for business unit' : 'Asset received successfully');

      const allConfirmed = updatedRows.every((row) => {
        const status = normalizeStatus(row.status);
        return status === 'LOCKED' || status === 'COMPLETED';
      });

      if (allConfirmed && batch?.id) {
        const { error: batchUpdateError } = await supabase
          .from('batches')
          .update({ status: 'RECEIVED' })
          .eq('id', batch.id);

        if (!batchUpdateError) {
          setBatch((prev) => (prev ? { ...prev, status: 'RECEIVED' } : prev));
          await writeAuditLog({
            action: 'BATCH_RECEIVED',
            entityType: 'batch',
            entityId: batch.id,
            metadata: {
              batch_code: batch.batch_code,
              receiver_code: batch.receiver_code
            }
          });
        }
      }
    } catch (err) {
      console.error(err);
      toast.error('Error confirming receive: ' + err.message);
    } finally {
      setProcessingAssetId(null);
    }
  };

  useEffect(() => {
    const currentBatch = batch;

    assetRows.forEach((asset) => {
      const storageKey = getResetStorageKey(asset.id);
      const storedValue = localStorage.getItem(storageKey);

      if (!storedValue || resetTimersRef.current[asset.id]) {
        return;
      }

      try {
        const parsed = JSON.parse(storedValue);
        const executeAt = Number(parsed.executeAt);

        if (!executeAt) {
          localStorage.removeItem(storageKey);
          return;
        }

        const remaining = executeAt - Date.now();

        if (remaining <= 0) {
          runAvailabilityReset(parsed.assetId, parsed.vehicleIds || [], currentBatch);
          return;
        }

        resetTimersRef.current[asset.id] = window.setTimeout(() => {
          runAvailabilityReset(parsed.assetId, parsed.vehicleIds || [], currentBatch);
        }, remaining);
      } catch (storageError) {
        console.error('Invalid reset storage entry:', storageError);
        localStorage.removeItem(storageKey);
      }
    });

    return () => {
      Object.values(resetTimersRef.current).forEach((timerId) => window.clearTimeout(timerId));
      resetTimersRef.current = {};
    };
  }, [assetRows, batch, refreshKey]);

  const handleRefresh = () => {
    Object.keys(resetTimersRef.current).forEach((assetId) => clearScheduledReset(assetId));
    setReceiverCode('');
    setBatchCode('');
    setBatch(null);
    setAssetRows([]);
    setRefreshKey((prev) => prev + 1);
  };

  const summary = useMemo(() => {
    return assetRows.reduce(
      (acc, asset) => {
        acc.assets += 1;
        acc.vehicles += (asset.vehicles || []).length;

        const status = normalizeStatus(asset.status);
        if (status === 'LOCKED') {
          acc.locked += 1;
        } else if (status === 'COMPLETED') {
          acc.completed += 1;
        } else {
          acc.pending += 1;
        }

        return acc;
      },
      { assets: 0, vehicles: 0, pending: 0, completed: 0, locked: 0 }
    );
  }, [assetRows]);

  return (
    <div className="receive-dashboard" style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      <h2 style={{ marginBottom: '8px' }}>Receive Dashboard</h2>
      <p style={{ marginTop: 0, color: '#486581' }}>
        Lookup a batch using receiver code or batch code and confirm received assets.
      </p>

      <div
        style={{
          background: '#f9fbfd',
          padding: '20px',
          borderRadius: '8px',
          marginBottom: '24px',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '15px',
          border: '1px solid #d9e2ec'
        }}
      >
        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>Receiver Code</label>
          <input
            type="text"
            placeholder="Enter RECEIVER CODE"
            value={receiverCode}
            onChange={(e) => setReceiverCode(e.target.value.toUpperCase())}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '5px',
              border: '1px solid #cbd2d9',
              fontSize: '16px'
            }}
          />
        </div>

        <div>
          <label style={{ display: 'block', fontWeight: 'bold', marginBottom: '8px' }}>Batch Code</label>
          <input
            type="text"
            placeholder="Enter BATCH CODE"
            value={batchCode}
            onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
            style={{
              width: '100%',
              padding: '12px',
              borderRadius: '5px',
              border: '1px solid #cbd2d9',
              fontSize: '16px'
            }}
          />
        </div>

        <div style={{ display: 'flex', gap: '10px', alignItems: 'end' }}>
          <button
            onClick={handleFetchBatch}
            disabled={loading}
            style={{
              padding: '12px 20px',
              background: loading ? '#9fb3c8' : '#0b69a3',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              fontSize: '15px',
              fontWeight: 'bold',
              cursor: loading ? 'not-allowed' : 'pointer',
              flex: 1
            }}
          >
            <b>{loading ? 'Loading...' : 'Fetch Batch'}</b>
          </button>

          <button
            onClick={handleRefresh}
            style={{
              padding: '12px 20px',
              background: '#6c757d',
              color: 'white',
              border: 'none',
              borderRadius: '5px',
              fontSize: '15px',
              fontWeight: 'bold',
              cursor: 'pointer'
            }}
          >
            <b>Refresh</b>
          </button>
        </div>
      </div>

      {batch && (
        <div
          style={{
            background: '#f8fbff',
            padding: '16px',
            borderRadius: '8px',
            marginBottom: '20px',
            border: '1px solid #d9e2ec',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '12px'
          }}
        >
          <div>
            <div style={{ fontSize: '12px', color: '#627d98' }}>Batch Code</div>
            <div style={{ fontWeight: 'bold' }}>{batch.batch_code || 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#627d98' }}>Receiver Code</div>
            <div style={{ fontWeight: 'bold' }}>{batch.receiver_code || 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#627d98' }}>Origin</div>
            <div style={{ fontWeight: 'bold' }}>{batch.origin || batch.location_from || 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#627d98' }}>Destination</div>
            <div style={{ fontWeight: 'bold' }}>{batch.destination || batch.location_to || 'N/A'}</div>
          </div>
          <div>
            <div style={{ fontSize: '12px', color: '#627d98' }}>Status</div>
            <div style={{ fontWeight: 'bold' }}>{formatStatus(batch.status)}</div>
          </div>
        </div>
      )}

      {assetRows.length > 0 && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
            gap: '12px',
            marginBottom: '20px'
          }}
        >
          {[
            ['Assets', summary.assets],
            ['Vehicles', summary.vehicles],
            ['Pending', summary.pending],
            ['Completed', summary.completed],
            ['Locked', summary.locked]
          ].map(([label, value]) => (
            <div
              key={label}
              style={{
                background: '#ffffff',
                border: '1px solid #d9e2ec',
                borderRadius: '8px',
                padding: '12px'
              }}
            >
              <div style={{ fontSize: '12px', color: '#627d98' }}>{label}</div>
              <div style={{ fontSize: '22px', fontWeight: 'bold', color: '#102a43' }}>{value}</div>
            </div>
          ))}
        </div>
      )}

      <div style={{ background: '#f0f8ff', padding: '20px', borderRadius: '8px', border: '1px solid #d9e2ec' }}>
        <h3 style={{ marginTop: 0 }}>Batch Assets ({assetRows.length})</h3>
        <div style={{ overflowX: 'auto' }}>
          <table border="1" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '980px' }}>
            <thead>
              <tr style={{ backgroundColor: '#dde7f0' }}>
                <th style={{ padding: '12px' }}>S/N</th>
                <th style={{ padding: '12px' }}>Asset Code</th>
                <th style={{ padding: '12px' }}>Asset Type</th>
                <th style={{ padding: '12px' }}>Vehicles (Chassis)</th>
                <th style={{ padding: '12px' }}>Driver Info</th>
                <th style={{ padding: '12px' }}>Current Status</th>
                <th style={{ padding: '12px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {assetRows.map((asset, index) => {
                const status = normalizeStatus(asset.status);
                const disabled =
                  processingAssetId === asset.id || status === 'LOCKED' || status === 'COMPLETED';

                return (
                  <tr key={asset.id || index} style={{ borderBottom: '1px solid #eee' }}>
                    <td style={{ padding: '12px' }}>{index + 1}</td>
                    <td style={{ padding: '12px' }}>{asset.asset_code || asset.id}</td>
                    <td style={{ padding: '12px' }}>{asset.asset_type || 'N/A'}</td>
                    <td style={{ padding: '12px' }}>
                      {(asset.vehicles || []).length > 0
                        ? asset.vehicles.map((vehicle) => vehicle.chassis_number || vehicle.id).join(', ')
                        : 'N/A'}
                    </td>
                    <td style={{ padding: '12px' }}>
                      {asset.driver_name || 'N/A'}
                      <br />
                      <span style={{ color: '#627d98', fontSize: '12px' }}>{asset.driver_phone || ''}</span>
                    </td>
                    <td style={{ padding: '12px' }}>{formatStatus(asset.status)}</td>
                    <td style={{ padding: '12px' }}>
                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          onClick={() => handleConfirmReceive(asset.id, false)}
                          disabled={disabled}
                          style={{
                            padding: '8px 12px',
                            background: disabled ? '#cbd2d9' : '#28a745',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px',
                            fontWeight: 'bold',
                            cursor: disabled ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <b>Confirm Receive</b>
                        </button>
                        <button
                          onClick={() => handleConfirmReceive(asset.id, true)}
                          disabled={disabled}
                          style={{
                            padding: '8px 12px',
                            background: disabled ? '#cbd2d9' : '#334e68',
                            color: 'white',
                            border: 'none',
                            borderRadius: '4px',
                            fontWeight: 'bold',
                            cursor: disabled ? 'not-allowed' : 'pointer'
                          }}
                        >
                          <b>Send to Business Unit</b>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {assetRows.length === 0 && (
                <tr>
                  <td colSpan="7" style={{ padding: '30px', textAlign: 'center', color: '#888' }}>
                    Enter receiver code or batch code above to fetch assets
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
