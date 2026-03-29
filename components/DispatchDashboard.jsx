import React, { useState, useEffect } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Select from 'react-select';

const DispatchDashboard = ({ user }) => {
  const [workflowType, setWorkflowType] = useState('single'); // 'single' or 'existing'
  const [inventory, setInventory] = useState([]);
  const [singleAssets, setSingleAssets] = useState([]); // for single workflow
  const [availableAssets, setAvailableAssets] = useState([]); // fetched existing assets
  const [inbound_location, setInboundLocation] = useState('');
  const [brand, setBrand] = useState('');
  const [category1, setCategory1] = useState('');
  const [chassis1_id, setChassis1Id] = useState('');
  const [merge_category, setMergeCategory] = useState('');
  const [chassis2_id, setChassis2Id] = useState('');
  const [destination_type, setDestinationType] = useState('');
  const [destination_name, setDestinationName] = useState('');
  const [driver_name, setDriverName] = useState('');
  const [driver_phone, setDriverPhone] = useState('');
  const [driver_license, setDriverLicense] = useState('');
  const [filteredChassis1, setFilteredChassis1] = useState([]);
  const [filteredChassis2, setFilteredChassis2] = useState([]);
  const [brands, setBrands] = useState([]);
  const [locations, setLocations] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [dispatchLocation, setDispatchLocation] = useState('');
  const [filteredAvailableAssets, setFilteredAvailableAssets] = useState([]);

  useEffect(() => {
    if (!user) {
      toast.error("Session expired. Please login again.");
    }
  }, [user]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: inv } = await supabase
          .from('vehicles')
          .select('*, locations(id, name)')
          .eq('status', 'At Yard')
          .is('asset_id', null);

        const { data: loc } = await supabase.from('locations').select('name');
        setLocations(loc?.map(l => l.name.toUpperCase()) || []);

        const safeInv = inv || [];
        const uniqueBrands = [...new Set(safeInv.map(v => v.brand).filter(Boolean))]
          .sort()
          .map(b => b.toUpperCase());

        setBrands(uniqueBrands);
        setInventory(safeInv);
      } catch (error) {
        console.error('Fetch error:', error);
        toast.error('Failed to load inventory');
      }
    };
    fetchData();
  }, [refreshKey]);

  useEffect(() => {
    if (workflowType === 'existing') {
      const fetchAssets = async () => {
        try {
          const { data: existingAssets } = await supabase
            .from('assets')
            .select('*, asset_vehicles(vehicle_id)')
            .eq('status', 'Available');
          setAvailableAssets(existingAssets || []);
        } catch (error) {
          console.error('Assets fetch error:', error);
          toast.error('Failed to load assets');
        }
      };
      fetchAssets();
    }
  }, [workflowType, refreshKey]);

  useEffect(() => {
    if (!dispatchLocation) {
      setFilteredAvailableAssets(availableAssets);
      return;
    }

    const filtered = availableAssets.filter(a => {
      return a.asset_vehicles?.some(av => {
        const vehicle = inventory.find(v => v.id === Number(av.vehicle_id));
        return vehicle?.locations?.name?.toUpperCase() === dispatchLocation.toUpperCase();
      });
    });

    setFilteredAvailableAssets(filtered);
  }, [dispatchLocation, availableAssets, inventory]);

  // Filter chassis1 (TRACTOR HEAD, TIPPER)
  useEffect(() => {
    if (!inbound_location || !brand || !category1) {
      setFilteredChassis1([]);
      return;
    }
    const filtered = inventory.filter(
      v =>
        v.locations?.name?.toUpperCase() === inbound_location.toUpperCase() &&
        v.brand?.toUpperCase() === brand.toUpperCase() &&
        v.category?.toUpperCase() === category1.toUpperCase() &&
        !singleAssets.some(sa => sa.chassis_ids?.some(id => Number(id) === Number(v.id)))
    );
    setFilteredChassis1(filtered);
  }, [inbound_location, brand, category1, inventory, singleAssets]);

  // Reset chassis2 whenever merge_category changes
  useEffect(() => {
    setChassis2Id('');
  }, [merge_category]);

  // Filter chassis2 (SEMI TRAILER, TANKER)
  useEffect(() => {
    if (!inbound_location || !merge_category) {
      setFilteredChassis2([]);
      return;
    }
    const filtered = inventory.filter(
      v =>
        v.locations?.name?.toUpperCase() === inbound_location.toUpperCase() &&
        v.category?.toUpperCase() === merge_category.toUpperCase() &&
        !singleAssets.some(sa => sa.chassis_ids?.some(id => Number(id) === Number(v.id)))
    );
    setFilteredChassis2(filtered);
  }, [inbound_location, merge_category, inventory, singleAssets]);

  const handleSelectChassis1 = (e) => {
    setChassis1Id(e.target.value);
  };

  const handleSelectChassis2 = (e) => {
    setChassis2Id(e.target.value);
  };

  const handleAddAsset = async () => {
    const missingFields = [];

    if (!inbound_location?.trim()) missingFields.push("Location");
    if (!brand?.trim()) missingFields.push("Brand");
    if (!category1?.trim()) missingFields.push("Category 1");
    if (!chassis1_id) missingFields.push("Chassis 1");

    if (merge_category && !chassis2_id) missingFields.push("Chassis 2");

    if (!destination_type?.trim()) missingFields.push("Destination Type");
    if (!destination_name?.trim()) missingFields.push("Destination Name");
    if (!driver_name?.trim()) missingFields.push("Driver Name");
    if (!driver_phone?.trim()) missingFields.push("Driver Phone");
    if (!driver_license?.trim()) missingFields.push("Driver License");

    if (missingFields.length > 0) {
      toast.error("Missing: " + missingFields.join(", "));
      return;
    }

    let vehicleIds = [Number(chassis1_id)];
    let assetType = category1;

    vehicleIds = vehicleIds.map(Number).sort((a, b) => a - b);

    if (category1 === 'TRACTOR HEAD' && merge_category && chassis2_id) {
      vehicleIds.push(Number(chassis2_id));
      vehicleIds = vehicleIds.map(Number).sort((a, b) => a - b);
      assetType = `TRACTOR HEAD + ${merge_category}`;
    }

    if (category1 === 'TIPPER' && (merge_category || chassis2_id)) {
      toast.error('TIPPER cannot be merged');
      return;
    }

    const asset = {
      inbound_location,
      brand,
      asset_type: assetType,
      chassis_ids: vehicleIds,
      destination: `${destination_type} - ${destination_name.toUpperCase()}`,
      driver_name,
      driver_phone,
      driver_license
    };
    setSingleAssets([...singleAssets, asset]);

    // Clear form
    setInboundLocation('');
    setBrand('');
    setCategory1('');
    setChassis1Id('');
    setMergeCategory('');
    setChassis2Id('');
    setDestinationType('');
    setDestinationName('');
    setDriverName('');
    setDriverPhone('');
    setDriverLicense('');
    toast.success('Asset added!');
  };

  const handleCreateBatches = async () => {
    if (!user?.id) {
      toast.error("User not logged in");
      return;
    }
    if (singleAssets.length === 0) {
      toast.error('No assets to create batches for');
      return;
    }

    const groups = {};
    singleAssets.forEach(asset => {
      const dest = asset.destination.toUpperCase();
      if (!groups[dest]) groups[dest] = [];
      groups[dest].push(asset);
    });

    const batchSummary = Object.entries(groups).map(([dest, assets]) =>
      `${assets.length} assets → ${dest}`
    ).join('\\n');

    const proceed = window.confirm(
      `Create batches for:\\n${batchSummary}\\n\\nStatus → In Transit\\nList stays for review.`
    );
    if (!proceed) return;

    try {
      let successCount = 0;
      for (const [dest, group] of Object.entries(groups)) {
        const locType = dest.includes('BUSINESS UNIT') ? 'Outbound' : 'Yard';
        const batchCode = 'BATCH-' + dest.substring(0, 3) + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();

        // Get location_from ID
        const { data: locData, error: locErr } = await supabase
          .from('locations')
          .select('id')
          .eq('name', group[0].inbound_location)
          .single();

        if (locErr) {
          console.error('Location lookup failed:', locErr);
          toast.error(`Invalid inbound location: ${group[0].inbound_location}`);
          continue;
        }
        if (!locData) {
          toast.error(`Location not found: ${group[0].inbound_location}`);
          continue;
        }

        const location_from_id = locData.id;

        // Create destination location
        const destName = dest;
        console.log('Creating location for dest:', destName);
        if (!destName?.trim()) {
          toast.error('Empty destination');
          continue;
        }

        // Check if exists
        const { data: existingLoc, error: existingErr } = await supabase
          .from('locations')
          .select('*')
          .eq('name', destName)
          .maybeSingle();

        let location_to_id;
        if (existingLoc) {
          location_to_id = existingLoc.id;
        } else {
          const { data: newLoc, error: insertErr } = await supabase
            .from('locations')
            .insert({ name: destName, type: locType })
            .select()
            .single();
          if (insertErr) {
            console.error('Location insert failed:', insertErr);
            toast.error(`Failed to create location "${destName}"`);
            continue;
          }
          location_to_id = newLoc.id;
        }

        // Create batch
        const { data: batchData, error: batchError } = await supabase
          .from('batches')
          .insert({
            batch_code: batchCode,
            location_from: location_from_id,
            location_to: location_to_id,
            created_by: user.id,
            status: 'In Transit'
          })
          .select()
          .single();

        if (batchError) {
          console.error('Batch creation failed:', batchError);
          toast.error(`Failed batch ${batchCode}: ${batchError.message}`);
          continue;
        }

        const batch_id = batchData.id;

        // Link assets
        for (const asset of group) {
          const sortedIds = asset.chassis_ids.map(Number).sort((a, b) => a - b);
          const { data: assetData, error: assetErr } = await supabase
            .from('assets')
            .select('id')
            .eq('chassis_ids', JSON.stringify(sortedIds))
            .eq('inbound_location', asset.inbound_location)
            .single();

          if (assetErr) {
            console.error('Asset lookup failed:', assetErr);
            continue;
          }
          if (!assetData?.id) {
            console.warn('Asset not found:', sortedIds.join(','));
            continue;
          }

          // Link batch_asset
          await supabase.from('batch_assets').insert({
            batch_id,
            asset_id: assetData.id,
            driver_name: asset.driver_name,
            driver_phone: asset.driver_phone,
            driver_license: asset.driver_license
          });

          // Update statuses
          await supabase.from('assets').update({ status: 'In Transit' }).eq('id', assetData.id);
          for (const vehicle_id of sortedIds) {
            await supabase.from('vehicles').update({ status: 'In Transit' }).eq('id', vehicle_id);
          }
        }

        toast.success(`✅ Batch ${batchCode} created (${group.length} assets)`);
        successCount++;
      }

      if (successCount > 0) {
        toast.success(`${successCount} batch(es) created! List preserved.`);
      }
    } catch (error) {
      console.error('Batch error:', error);
      toast.error('Batch creation failed: ' + error.message);
    }
  };

  const handleDispatchExisting = async () => {
    if (!user?.id) {
      toast.error("User not logged in");
      return;
    }
    if (!chassis1_id) {
      toast.error('Select an asset');
      return;
    }

    const missingFields = [];
    if (!destination_type?.trim()) missingFields.push("Destination Type");
    if (!destination_name?.trim()) missingFields.push("Destination Name");
    if (!driver_name?.trim()) missingFields.push("Driver Name");
    if (!driver_phone?.trim()) missingFields.push("Driver Phone");
    if (!driver_license?.trim()) missingFields.push("Driver License");

    if (missingFields.length > 0) {
      toast.error("Missing: " + missingFields.join(", "));
      return;
    }

    const selectedAsset = availableAssets.find(a => a.id === Number(chassis1_id));
    if (!selectedAsset) {
      toast.error('Invalid asset');
      return;
    }

    const dest = `${destination_type} - ${destination_name.toUpperCase()}`;
    const batchCode = 'BATCH-' + dest.substring(0, 3) + '-' + Date.now().toString().slice(-5);

    const firstVehicleData = inventory.find(v => v.id === Number(selectedAsset.asset_vehicles?.[0]?.vehicle_id));
    if (!firstVehicleData) {
      toast.error("Vehicle not found for this asset");
      return;
    }

    try {
      // Location from
      const { data: locFromData, error: locFromErr } = await supabase
        .from('locations')
        .select('id')
        .eq('name', firstVehicleData.locations?.name || selectedAsset.inbound_location)
        .single();
      if (locFromErr || !locFromData) {
        toast.error('Source location not found');
        return;
      }

      // Destination location
      const locType = dest.includes('BUSINESS UNIT') ? 'Outbound' : 'Yard';
      const { data: existingLoc, error } = await supabase
        .from('locations')
        .select('*')
        .eq('name', dest);
      let location_to_id = existingLoc?.[0]?.id;
      if (!location_to_id) {
        const { data: newLoc, error: insertErr } = await supabase
          .from('locations')
          .insert([{ name: dest, type: locType }])
          .select()
          .single();
        if (insertErr) {
          console.error('Location insert failed:', insertErr);
          toast.error('Destination location failed');
          return;
        }
        location_to_id = newLoc.id;
      }


      // Update asset
      await supabase
        .from('assets')
        .update({ status: 'In Transit', location_to: location_to_id })
        .eq('id', selectedAsset.id);

      // Create batch
      const { data: batchData, error: batchError } = await supabase
        .from('batches')
        .insert({
          batch_code: batchCode,
          location_from: locFromData.id,
          location_to: location_to_id,
          created_by: user.id,
          status: 'In Transit'
        })
        .select()
        .single();

      if (batchError || !batchData) {
        toast.error('Batch creation failed');
        return;
      }

      // Link
      await supabase.from('batch_assets').insert({
        batch_id: batchData.id,
        asset_id: selectedAsset.id,
        driver_name,
        driver_phone,
        driver_license
      });

      // Update vehicles
      for (const { vehicle_id } of selectedAsset.asset_vehicles || []) {
        await supabase.from('vehicles').update({ status: 'In Transit' }).eq('id', Number(vehicle_id));
      }

      toast.success(`Dispatched ${batchCode}`);
      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error('Dispatch error:', error);
      toast.error('Dispatch failed: ' + error.message);
    }
  };

  const handleSaveAssets = async () => {
    if (singleAssets.length === 0) {
      toast.error("No assets to save");
      return;
    }

    const proceed = window.confirm(
      `Save ${singleAssets.length} assets to database?` +
      `\nYour local list will remain for dispatch.`
    );
    if (!proceed) return;

    try {
      // Duplicate check
      const { data: allAssets, error: fetchErr } = await supabase
        .from('assets')
        .select('chassis_ids');

      if (fetchErr) {
        console.error('Failed to fetch existing assets:', fetchErr);
        toast.error('Failed to check duplicates');
        return;
      }

      const existingSets = new Set();
      allAssets?.forEach(asset => {
        try {
          const ids = JSON.parse(asset.chassis_ids || '[]').map(Number).sort((x, y) => x - y);
          const key = ids.join('-');
          existingSets.add(key);
        } catch (e) {
          console.warn('Invalid chassis_ids', asset.id);
        }
      });

      const newAssets = singleAssets.filter(asset => {
        const key = asset.chassis_ids
          .map(Number)
          .sort((a, b) => a - b)
          .join('-');
        return !existingSets.has(key);
      });

      if (newAssets.length === 0) {
        toast.info("All assets already saved.");
        return;
      }

      let savedCount = 0;
      for (const asset of newAssets) {
        // Lookup location_from ID
        const { data: locFrom, error: locFromErr } = await supabase
          .from('locations')
          .select('id')
          .eq('name', asset.inbound_location)
          .single();

        if (locFromErr || !locFrom?.id) {
          console.error('Location from not found:', asset.inbound_location, locFromErr);
          continue;
        }

        // Lookup or create location_to
        const { data: existingLoc } = await supabase
          .from('locations')
          .select('id')
          .eq('name', asset.destination)
          .maybeSingle();

        let location_to_id;
        if (existingLoc?.id) {
          location_to_id = existingLoc.id;
        } else {
          const { data: newLoc, error: newLocErr } = await supabase
            .from('locations')
            .insert({
              name: asset.destination,
              type: 'Yard'
            })
            .select()
            .single();

          if (newLocErr || !newLoc?.id) {
            console.error('Failed to create location_to:', asset.destination, newLocErr);
            continue;
          }
          location_to_id = newLoc.id;
        }

        const sortedIds = asset.chassis_ids.map(Number).sort((a, b) => a - b);
        const { data: insertedAsset, error } = await supabase
          .from('assets')
          .insert({
            asset_type: asset.asset_type,
            location_from: locFrom.id,
            location_to: location_to_id,
            chassis_ids: JSON.stringify(sortedIds),
            driver_name: asset.driver_name,
            driver_phone: asset.driver_phone,
            driver_license: asset.driver_license,
            status: 'Available'
          })
          .select()
          .single();

        if (error || !insertedAsset) {
          console.error("Insert failed:", asset, error);
        } else {
          savedCount++;
          // Link vehicles to asset
          for (const id of sortedIds) {
            await supabase
              .from('vehicles')
              .update({
                status: 'Merged',
                asset_id: insertedAsset.id
              })
              .eq('id', id);
          }
        }
      }

      toast.success(`Saved ${savedCount} new assets!`);
    } catch (error) {
      console.error('Save error:', error);
      toast.error('Save failed: ' + error.message);
    }
  };

  const handleCancel = (index) => {
    const updated = [...singleAssets];
    updated.splice(index, 1);
    setSingleAssets(updated);
  };

  const handleRefresh = () => {
    setSingleAssets([]);
    setInboundLocation('');
    setBrand('');
    setCategory1('');
    setChassis1Id('');
    setMergeCategory('');
    setChassis2Id('');
    setDestinationType('');
    setDestinationName('');
    setDriverName('');
    setDriverPhone('');
    setDriverLicense('');
    setRefreshKey(prev => prev + 1);
  };

  // Asset summaries
  const assetSummary = {};
  inventory.forEach(v => {
    const loc = v.locations?.name?.toUpperCase() || 'UNKNOWN';
    const brand = v.brand?.toUpperCase() || 'UNKNOWN';
    const cat = v.category?.toUpperCase() || 'UNKNOWN';

    if (!assetSummary[loc]) assetSummary[loc] = {};
    if (!assetSummary[loc][brand]) assetSummary[loc][brand] = {};
    if (!assetSummary[loc][brand][cat]) assetSummary[loc][brand][cat] = 0;

    assetSummary[loc][brand][cat]++;
  });

  const tableTotals = {};
  singleAssets.forEach(a => {
    const cat = a.asset_type?.toUpperCase() || 'UNKNOWN';
    if (!tableTotals[cat]) tableTotals[cat] = 0;
    tableTotals[cat] += a.chassis_ids?.length || 1;
  });

  return (
    <div className="dispatch-dashboard" style={{ padding: '20px', maxWidth: '1400px', margin: '0 auto' }}>
      <h2>Dispatch Dashboard</h2>

      {/* Asset Summary */}
      <div style={{ background: '#fff3cd', padding: 15, marginBottom: 20, borderRadius: '8px' }}>
        <h3>Asset Availability Summary</h3>
        {Object.entries(assetSummary).map(([location, brands]) => (
          <div key={location} style={{ marginBottom: 10 }}>
            <strong>{location}</strong>
            {Object.entries(brands).map(([brandName, categories]) => (
              <div key={brandName} style={{ marginLeft: 15 }}>
                <b>{brandName}</b>
                <ul style={{ margin: 0, paddingLeft: '20px' }}>
                  {Object.entries(categories).map(([cat, count]) => (
                    <li key={cat}>{cat}: {count}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>

      {/* Workflow */}
      <div style={{ background: '#f9f9f9', padding: '20px', borderRadius: '8px', marginBottom: '30px' }}>
        <h3>Dispatch Workflow</h3>
        <div style={{ marginBottom: '20px' }}>
          <button
            onClick={() => setWorkflowType('single')}
            style={{
              marginRight: '10px',
              padding: '8px 15px',
              background: workflowType === 'single' ? '#007bff' : '#ccc',
              color: 'white',
              border: 'none',
              borderRadius: '5px'
            }}
          >
            Single Vehicle Merge
          </button>
          <button
            onClick={() => setWorkflowType('existing')}
            style={{
              padding: '8px 15px',
              background: workflowType === 'existing' ? '#007bff' : '#ccc',
              color: 'white',
              border: 'none',
              borderRadius: '5px'
            }}
          >
            Dispatch Existing Asset
          </button>
        </div>

        {workflowType === 'single' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '15px' }}>
            <div>
              <label>Inbound Yard Location:</label>
              <select value={inbound_location} onChange={(e) => setInboundLocation(e.target.value)}>
                <option value="">Select Location</option>
                {locations.map((l, i) => <option key={i} value={l}>{l}</option>)}
              </select>
            </div>
            <div>
              <label>Brand:</label>
              <select value={brand} onChange={(e) => setBrand(e.target.value)}>
                <option value="">Select Brand</option>
                {brands.map((b, i) => <option key={i} value={b}>{b}</option>)}
              </select>
            </div>
            <div>
              <label>Category 1:</label>
              <select value={category1} onChange={(e) => setCategory1(e.target.value)}>
                <option value="">Select</option>
                <option value="TRACTOR HEAD">TRACTOR HEAD</option>
                <option value="TIPPER">TIPPER</option>
              </select>
            </div>
            <div>
              <label>Chassis 1:</label>
              <Select
                options={filteredChassis1.map(v => ({ value: v.id, label: `${v.chassis_number} - ${v.category}` }))}
                value={filteredChassis1.find(v => v.id === Number(chassis1_id)) ? {
                  value: chassis1_id,
                  label: `${filteredChassis1.find(v => v.id === Number(chassis1_id)).chassis_number} - ${filteredChassis1.find(v => v.id === Number(chassis1_id)).category}`
                } : null}
                onChange={(selected) => setChassis1Id(selected?.value || '')}
                isClearable
                placeholder="Select Chassis (filtered)"
              />
            </div>
            <div>
              <label>Merge Category:</label>
              <select value={merge_category} onChange={(e) => setMergeCategory(e.target.value)}>
                <option value="">Select (for Tractor Head)</option>
                <option value="SEMI TRAILER">SEMI TRAILER</option>
                <option value="TANKER">TANKER</option>
              </select>
            </div>
            <div>
              <label>Chassis 2:</label>
              <Select
                options={filteredChassis2.map(v => ({ value: v.id, label: `${v.chassis_number} - ${v.category}` }))}
                value={filteredChassis2.find(v => v.id === Number(chassis2_id)) ? {
                  value: chassis2_id,
                  label: `${filteredChassis2.find(v => v.id === Number(chassis2_id)).chassis_number} - ${filteredChassis2.find(v => v.id === Number(chassis2_id)).category}`
                } : null}
                onChange={(selected) => setChassis2Id(selected?.value || '')}
                isClearable
                placeholder="Select Merge Chassis (optional)"
              />
            </div>
            <div>
              <label>Destination Type:</label>
              <select value={destination_type} onChange={(e) => setDestinationType(e.target.value)}>
                <option value="">Select Type</option>
                <option value="TEMPORARY YARD">TEMPORARY YARD</option>
                <option value="ASSEMBLY YARD">ASSEMBLY YARD</option>
                <option value="BUSINESS UNIT">BUSINESS UNIT</option>
              </select>
            </div>
            <div>
              <label>Destination Name:</label>
              <input value={destination_name} onChange={(e) => setDestinationName(e.target.value)} placeholder="Enter destination name" />
            </div>
            <div>
              <label>Driver Name:</label>
              <input value={driver_name} onChange={(e) => setDriverName(e.target.value)} placeholder="Driver name" />
            </div>
            <div>
              <label>Driver Phone:</label>
              <input value={driver_phone} onChange={(e) => setDriverPhone(e.target.value)} placeholder="Phone" />
            </div>
            <div>
              <label>Driver License:</label>
              <input value={driver_license} onChange={(e) => setDriverLicense(e.target.value)} placeholder="License" />
            </div>
            <button onClick={handleAddAsset} style={{ marginTop: '20px', padding: '12px 30px', background: '#28a745', color: 'white', border: 'none', borderRadius: '5px', fontSize: '16px' }}>
              <b>Add Asset</b>
            </button>
          </div>
        ) : (
          <div>
            <h4>Select Existing Asset</h4>
            <div style={{ marginBottom: '15px' }}>
              <label>Dispatch From Location:</label>
              <select value={dispatchLocation} onChange={(e) => setDispatchLocation(e.target.value)}>
                <option value="">Select Location</option>
                {locations.map((loc, i) => (
                  <option key={i} value={loc}>{loc}</option>
                ))}
              </select>
            </div>
            <Select
              options={filteredAvailableAssets.map(a => ({
                value: a.id,
                label: `${a.asset_type} - ${a.asset_vehicles?.map(({ vehicle_id }) => {
                  const vehicle = inventory.find(v => v.id === Number(vehicle_id));
                  return vehicle ? vehicle.chassis_number : vehicle_id;
                }).join(', ')}`
              }))}
              value={filteredAvailableAssets.find(a => a.id === Number(chassis1_id)) ? {
                value: chassis1_id,
                label: `${filteredAvailableAssets.find(a => a.id === Number(chassis1_id)).asset_type} - ${filteredAvailableAssets.find(a => a.id === Number(chassis1_id)).asset_vehicles?.map(({ vehicle_id }) => {
                  const vehicle = inventory.find(v => v.id === Number(vehicle_id));
                  return vehicle ? vehicle.chassis_number : vehicle_id;
                }).join(', ')}`
              } : null}
              onChange={(selected) => setChassis1Id(selected?.value || '')}
              isClearable
              placeholder="Select Asset (filtered by location)"
            />
            {/* --- Compute asset summary by type for filteredAvailableAssets --- */}
            {(() => {
              const assetSummaryByType = {};
              filteredAvailableAssets.forEach(a => {
                const type = a.asset_type?.toUpperCase() || 'UNKNOWN';
                if (!assetSummaryByType[type]) assetSummaryByType[type] = 0;
                assetSummaryByType[type] += a.asset_vehicles?.length || 1;
              });

              return dispatchLocation && Object.keys(assetSummaryByType).length > 0 ? (
                <div style={{
                  margin: '10px 0',
                  padding: '10px',
                  background: '#e9f7ef',
                  borderRadius: '6px',
                  border: '1px solid #28a745'
                }}>
                  <b>Available Assets at {dispatchLocation}:</b>
                  <ul style={{ margin: 0, paddingLeft: '20px' }}>
                    {Object.entries(assetSummaryByType).map(([type, count]) => (
                      <li key={type}>{type}: {count}</li>
                    ))}
                  </ul>
                </div>
              ) : null;
            })()}

            <div style={{ marginTop: '15px' }}>
              <label>Destination Type:</label>
              <select value={destination_type} onChange={(e) => setDestinationType(e.target.value)}>
                <option value="">Select Type</option>
                <option value="TEMPORARY YARD">TEMPORARY YARD</option>
                <option value="ASSEMBLY YARD">ASSEMBLY YARD</option>
                <option value="BUSINESS UNIT">BUSINESS UNIT</option>
              </select>
            </div>
            <div>
              <label>Destination Name:</label>
              <input value={destination_name} onChange={(e) => setDestinationName(e.target.value)} placeholder="Enter destination name" />
            </div>
            <div>
              <label>Driver Name:</label>
              <input value={driver_name} onChange={(e) => setDriverName(e.target.value)} placeholder="Driver name" />
            </div>
            <div>
              <label>Driver Phone:</label>
              <input value={driver_phone} onChange={(e) => setDriverPhone(e.target.value)} placeholder="Phone" />
            </div>
            <div>
              <label>Driver License:</label>
              <input value={driver_license} onChange={(e) => setDriverLicense(e.target.value)} placeholder="License" />
            </div>
            <button onClick={handleDispatchExisting} style={{ marginTop: '20px', padding: '12px 30px', background: '#28a745', color: 'white', border: 'none', borderRadius: '5px', fontSize: '16px' }}>
              Dispatch Asset
            </button>
          </div>
        )}

        {/* Asset List & Batch */}
        <div style={{ background: '#f0f8ff', padding: '20px', borderRadius: '8px' }}>
          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px' }}>
            <button
              onClick={handleSaveAssets}
              disabled={singleAssets.length === 0}
              style={{
                padding: '12px 30px',
                background: singleAssets.length === 0 ? '#ccc' : '#17a2b8',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                fontSize: '16px',
                cursor: singleAssets.length === 0 ? 'not-allowed' : 'pointer'
              }}
              title={singleAssets.length === 0 ? 'Add assets first' : 'Saves to DB without clearing list'}
            >
              <b>💾 Save Assets ({singleAssets.length})</b>
            </button>
            <button
              onClick={handleCreateBatches}
              disabled={singleAssets.length === 0}
              style={{
                padding: '12px 30px',
                background: singleAssets.length === 0 ? '#ccc' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                fontSize: '16px',
                cursor: singleAssets.length === 0 ? 'not-allowed' : 'pointer'
              }}
              title={singleAssets.length === 0 ? 'Save assets first' : 'Create batches by destination'}
            >
              <b>🚚 Create Batches ({singleAssets.length})</b>
            </button>
          </div>

          <h3>Single Assets List ({singleAssets.length})</h3>
          <div style={{ overflowX: 'auto' }}>
            <table border="1" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '800px' }}>
              <thead>
                <tr style={{ backgroundColor: '#ddd' }}>
                  <th>S/N</th>
                  <th>Location</th>
                  <th>Brand</th>
                  <th>Asset Type</th>
                  <th>Chassis IDs</th>
                  <th>Destination</th>
                  <th>Driver</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {singleAssets.map((a, i) => (
                  <tr key={i}>
                    <td>{i + 1}</td>
                    <td>{a.inbound_location}</td>
                    <td>{a.brand}</td>
                    <td>{a.asset_type}</td>
                    <td>{a.chassis_ids?.map(id => {
                      const vehicle = inventory.find(v => v.id === Number(id));
                      return vehicle ? vehicle.chassis_number : id;
                    }).join(', ') || 'N/A'}</td>
                    <td>{a.destination}</td>
                    <td>
                      {a.driver_name} ({a.driver_phone})<br />
                      <small>{a.driver_license}</small>
                    </td>
                    <td>
                      <button onClick={() => handleCancel(i)} style={{ color: 'red', background: 'none', border: 'none' }}>
                        <b>Remove</b>
                      </button>
                    </td>
                  </tr>
                ))}
                {singleAssets.length > 0 && (
                  <tr style={{ backgroundColor: '#eee', fontWeight: 'bold' }}>
                    <td colSpan="2">Totals</td>
                    <td>
                      {Object.entries(tableTotals).map(([cat, count]) => (
                        <div key={cat}>{cat}: {count}</div>
                      ))}
                    </td>
                    <td colSpan="4"></td>
                  </tr>
                )}
                {singleAssets.length === 0 && (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '30px', color: '#888' }}>
                      No assets - Add using filter form above
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <ToastContainer />
      </div>
    </div>
  );
};

export default DispatchDashboard;

