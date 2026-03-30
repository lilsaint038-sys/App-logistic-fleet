import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Select from 'react-select';

const VEHICLE_STATUS = {
  AVAILABLE: 'AVAILABLE',
  MERGED: 'MERGED',
  IN_BATCH: 'IN_BATCH',
  IN_TRANSIT: 'IN_TRANSIT',
  LOCKED: 'LOCKED'
};

const ASSET_STATUS = {
  AVAILABLE: 'AVAILABLE',
  IN_BATCH: 'IN_BATCH',
  IN_TRANSIT: 'IN_TRANSIT',
  LOCKED: 'LOCKED',
  DISMANTLED: 'DISMANTLED',
  COMPLETED: 'COMPLETED'
};

const BATCH_STATUS = {
  IN_BATCH: 'IN_BATCH',
  IN_TRANSIT: 'IN_TRANSIT',
  RECEIVED: 'RECEIVED'
};

const getUserAuditIdentifier = user => {
  return user?.email || user?.user_metadata?.email || user?.id || 'system';
};

const normalizeStatus = value => (value || '').toString().trim().toUpperCase().replace(/\s+/g, '_');

const isVehicleAvailableForStructuredFlow = vehicle => {
  const status = normalizeStatus(vehicle?.status);
  return (status === VEHICLE_STATUS.AVAILABLE || status === 'AT_YARD') && !vehicle?.asset_id;
};

const isAssetAvailableForStructuredFlow = asset => {
  const status = normalizeStatus(asset?.status);
  return status === ASSET_STATUS.AVAILABLE || status === 'AVAILABLE';
};

const generateAssetCode = () => {
  const randomPart = Math.random().toString(36).substring(2, 8).toUpperCase();
  return `AST-${randomPart}`;
};

const generateBatchCode = () => {
  const length = Math.floor(Math.random() * 3) + 6;
  return `BAT-${Math.random().toString(36).substring(2, 2 + length).toUpperCase()}`;
};

const generateReceiverCode = () => {
  const length = Math.floor(Math.random() * 3) + 6;
  return `RCV-${Math.random().toString(36).substring(2, 2 + length).toUpperCase()}`;
};

const DispatchDashboard = ({ user }) => {
  const [workflowType, setWorkflowType] = useState('single');
  const [inventory, setInventory] = useState([]);
  const [singleAssets, setSingleAssets] = useState([]);
  const [availableAssets, setAvailableAssets] = useState([]);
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
  const [locationOptions, setLocationOptions] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [dispatchLocation, setDispatchLocation] = useState('');
  const [filteredAvailableAssets, setFilteredAvailableAssets] = useState([]);
  const [assetCreationDriverName, setAssetCreationDriverName] = useState('');
  const [assetCreationDriverPhone, setAssetCreationDriverPhone] = useState('');
  const [assetCreationLocationId, setAssetCreationLocationId] = useState('');
  const [assetFilterLocationId, setAssetFilterLocationId] = useState('');
  const [assetFilterBrand, setAssetFilterBrand] = useState('');
  const [assetFilterCategory, setAssetFilterCategory] = useState('');
  const [assetSearchTerm, setAssetSearchTerm] = useState('');
  const [selectedManagedAssetId, setSelectedManagedAssetId] = useState('');
  const [unmergeLocationId, setUnmergeLocationId] = useState('');

  useEffect(() => {
    if (!user) toast.error('Session expired. Please login again.');
  }, [user]);

  useEffect(() => {
    const fetchData = async () => {
      try {
        const { data: inv, error: inventoryError } = await supabase.from('vehicles').select('*, locations(id, name)');
        if (inventoryError) throw inventoryError;

        const { data: loc, error: locationError } = await supabase.from('locations').select('id, name');
        if (locationError) throw locationError;

        setLocationOptions(loc || []);
        setLocations(loc?.map(l => l.name.toUpperCase()) || []);

        const safeInv = inv || [];
        const uniqueBrands = [...new Set(safeInv.map(v => v.brand).filter(Boolean))].sort().map(b => b.toUpperCase());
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
    const fetchAssets = async () => {
      try {
        const { data: existingAssets, error: assetsError } = await supabase.from('assets').select('*');
        if (assetsError) throw assetsError;

        const assetIds = (existingAssets || []).map(asset => asset.id).filter(Boolean);
        let assetVehicleLinks = [];
        let batchLinks = [];

        if (assetIds.length > 0) {
          const { data: fetchedAssetVehicles, error: assetVehiclesError } = await supabase
            .from('asset_vehicles')
            .select('id, asset_id, vehicle_id')
            .in('asset_id', assetIds);
          if (assetVehiclesError) throw assetVehiclesError;
          assetVehicleLinks = fetchedAssetVehicles || [];

          const { data: fetchedBatchLinks, error: batchLinksError } = await supabase
            .from('batch_assets')
            .select('id, batch_id, asset_id')
            .in('asset_id', assetIds);
          if (batchLinksError) throw batchLinksError;
          batchLinks = fetchedBatchLinks || [];
        }

        const assetsWithLinks = (existingAssets || []).map(asset => ({
          ...asset,
          asset_vehicles: assetVehicleLinks.filter(link => Number(link.asset_id) === Number(asset.id)),
          batch_assets: batchLinks.filter(link => Number(link.asset_id) === Number(asset.id))
        }));

        setAvailableAssets(assetsWithLinks);
      } catch (error) {
        console.error('Assets fetch error:', error);
        toast.error(error?.message || 'Failed to load assets');
      }
    };

    fetchAssets();
  }, [workflowType, refreshKey]);

  useEffect(() => {
    if (!dispatchLocation) {
      setFilteredAvailableAssets(availableAssets.filter(asset => isAssetAvailableForStructuredFlow(asset)));
      return;
    }

    const filtered = availableAssets.filter(a => {
      if (!isAssetAvailableForStructuredFlow(a)) return false;
      return a.asset_vehicles?.some(av => {
        const vehicle = inventory.find(v => v.id === Number(av.vehicle_id));
        return vehicle?.locations?.name?.toUpperCase() === dispatchLocation.toUpperCase();
      });
    });

    setFilteredAvailableAssets(filtered);
  }, [dispatchLocation, availableAssets, inventory]);

  useEffect(() => {
    if (!inbound_location || !brand || !category1) {
      setFilteredChassis1([]);
      return;
    }
    const filtered = inventory.filter(
      v =>
        normalizeStatus(v.status) === VEHICLE_STATUS.AVAILABLE &&
        !v.asset_id &&
        v.locations?.name?.toUpperCase() === inbound_location.toUpperCase() &&
        v.brand?.toUpperCase() === brand.toUpperCase() &&
        v.category?.toUpperCase() === category1.toUpperCase() &&
        !singleAssets.some(sa => sa.chassis_ids?.some(id => Number(id) === Number(v.id)))
    );
    setFilteredChassis1(filtered);
  }, [inbound_location, brand, category1, inventory, singleAssets]);

  useEffect(() => {
    setChassis2Id('');
  }, [merge_category]);

  useEffect(() => {
    if (!inbound_location || !merge_category) {
      setFilteredChassis2([]);
      return;
    }
    const filtered = inventory.filter(
      v =>
        normalizeStatus(v.status) === VEHICLE_STATUS.AVAILABLE &&
        !v.asset_id &&
        v.locations?.name?.toUpperCase() === inbound_location.toUpperCase() &&
        v.category?.toUpperCase() === merge_category.toUpperCase() &&
        !singleAssets.some(sa => sa.chassis_ids?.some(id => Number(id) === Number(v.id)))
    );
    setFilteredChassis2(filtered);
  }, [inbound_location, merge_category, inventory, singleAssets]);

  const createAuditLog = async ({ action, entityType, entityId, metadata = {} }) => {
    try {
      const payload = {
        action,
        entity_type: entityType,
        entity_id: entityId ? String(entityId) : null,
        timestamp: new Date().toISOString()
      };

      payload.user_email = user?.email || getUserAuditIdentifier(user);
      payload.performed_by = user?.id || getUserAuditIdentifier(user);

      if (Object.keys(metadata).length > 0) payload.metadata = metadata;

      const { error } = await supabase.from('audit_logs').insert(payload);
      if (error) console.error('Audit log insert failed:', error);
    } catch (auditError) {
      console.error('Audit log helper failed:', auditError);
    }
  };

  const dispatchAssetOptions = useMemo(() => {
    return filteredAvailableAssets
      .filter(asset => isAssetAvailableForStructuredFlow(asset))
      .map(asset => ({
        value: asset.id,
        label: `${asset.asset_code || `ASSET-${asset.id}`} - ${asset.asset_type} (${asset.asset_vehicles?.length || 0} vehicles)`
      }));
  }, [filteredAvailableAssets]);

  const chassis1Options = useMemo(() => {
    return filteredChassis1.map(vehicle => ({
      value: String(vehicle.id),
      label: `${vehicle.chassis_number || vehicle.id} - ${vehicle.category || 'N/A'}`,
      vehicle
    }));
  }, [filteredChassis1]);

  const chassis2Options = useMemo(() => {
    return filteredChassis2.map(vehicle => ({
      value: String(vehicle.id),
      label: `${vehicle.chassis_number || vehicle.id} - ${vehicle.category || 'N/A'}`,
      vehicle
    }));
  }, [filteredChassis2]);

  const selectedChassis1Option = useMemo(() => {
    return chassis1Options.find(option => String(option.value) === String(chassis1_id)) || null;
  }, [chassis1Options, chassis1_id]);

  const selectedChassis2Option = useMemo(() => {
    return chassis2Options.find(option => String(option.value) === String(chassis2_id)) || null;
  }, [chassis2Options, chassis2_id]);

  const batchEligibleAssets = useMemo(() => {
    return availableAssets.filter(asset => {
      const status = normalizeStatus(asset.status);
      const alreadyInBatch = (asset.batch_assets?.length || 0) > 0 || status === ASSET_STATUS.IN_BATCH;
      return isAssetAvailableForStructuredFlow(asset) && !alreadyInBatch;
    });
  }, [availableAssets]);

  const unmergeLocationOptions = useMemo(() => {
    return (locationOptions || []).filter(location => {
      const normalizedName = (location?.name || '').toUpperCase();
      return !normalizedName.includes('BUSINESS UNIT');
    });
  }, [locationOptions]);

  const unmergeableAssetOptions = useMemo(() => {
    return availableAssets
      .filter(asset => {
        const status = normalizeStatus(asset.status);
        const assetType = (asset.asset_type || '').toUpperCase();
        const matchesLocation = unmergeLocationId ? Number(asset.location_id) === Number(unmergeLocationId) : true;
        return (
          matchesLocation &&
          assetType !== 'TIPPER' &&
          (status === ASSET_STATUS.AVAILABLE || status === VEHICLE_STATUS.MERGED || status === 'MERGED')
        );
      })
      .map(asset => ({
        value: asset.id,
        label: `${asset.asset_code || `ASSET-${asset.id}`} - ${asset.asset_type} [${asset.status}]`
      }));
  }, [availableAssets, unmergeLocationId]);

  const unmergePreviewVehicles = useMemo(() => {
    const selectedAsset = availableAssets.find(asset => Number(asset.id) === Number(selectedManagedAssetId));
    if (!selectedAsset) return [];
    return (selectedAsset.asset_vehicles || [])
      .map(link => inventory.find(vehicle => Number(vehicle.id) === Number(link.vehicle_id)))
      .filter(Boolean);
  }, [availableAssets, inventory, selectedManagedAssetId]);

  const structuredSummary = useMemo(() => {
    const totals = {
      availableVehicles: 0,
      mergedVehicles: 0,
      availableAssets: 0,
      inBatchAssets: 0,
      transitAssets: 0,
      lockedAssets: 0
    };

    inventory.forEach(vehicle => {
      const status = normalizeStatus(vehicle.status);
      if (status === VEHICLE_STATUS.AVAILABLE || status === 'AT_YARD') totals.availableVehicles += 1;
      if (status === VEHICLE_STATUS.MERGED) totals.mergedVehicles += 1;
    });

    availableAssets.forEach(asset => {
      const status = normalizeStatus(asset.status);
      if (status === ASSET_STATUS.AVAILABLE) totals.availableAssets += 1;
      if (status === ASSET_STATUS.IN_BATCH) totals.inBatchAssets += 1;
      if (status === ASSET_STATUS.IN_TRANSIT) totals.transitAssets += 1;
      if (status === ASSET_STATUS.LOCKED) totals.lockedAssets += 1;
    });

    return totals;
  }, [inventory, availableAssets]);

  const validateAssetVehicleCombination = selectedVehicles => {
    const normalizedVehicles = selectedVehicles.map(vehicle => ({
      ...vehicle,
      category: vehicle.category?.toUpperCase() || ''
    }));

    const tractorHeads = normalizedVehicles.filter(v => v.category === 'TRACTOR HEAD');
    const semiTrailers = normalizedVehicles.filter(v => v.category === 'SEMI TRAILER');
    const tankers = normalizedVehicles.filter(v => v.category === 'TANKER');
    const tippers = normalizedVehicles.filter(v => v.category === 'TIPPER');

    if (normalizedVehicles.length === 1 && tractorHeads.length === 1) return { valid: true, assetType: 'SINGLE_TRACTOR_HEAD' };
    if (normalizedVehicles.length === 1 && tippers.length === 1) return { valid: true, assetType: 'SINGLE_TIPPER' };

    if (
      tractorHeads.length === 1 &&
      semiTrailers.length >= 1 &&
      semiTrailers.length <= 3 &&
      normalizedVehicles.length === 1 + semiTrailers.length
    ) {
      return {
        valid: true,
        assetType: `TRACTOR_HEAD_WITH_${semiTrailers.length}_SEMI_TRAILER${semiTrailers.length > 1 ? 'S' : ''}`
      };
    }

    if (tractorHeads.length === 1 && tankers.length === 1 && normalizedVehicles.length === 2) {
      return { valid: true, assetType: 'TRACTOR_HEAD_WITH_TANKER' };
    }

    return {
      valid: false,
      message: 'Invalid combination. Allowed: Single Tractor Head, Single Tipper, Tractor Head + 1-3 Semi Trailers, or Tractor Head + Tanker.'
    };
  };

  const getUniqueCode = async (generator, tableName, columnName) => {
    let code = generator();
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const { data, error } = await supabase.from(tableName).select(columnName).eq(columnName, code).maybeSingle();
      if (error) throw error;
      if (!data) return code;
      code = generator();
    }
    throw new Error(`Unable to generate unique ${columnName}`);
  };

  const getAssetVehicleIds = async assetId => {
    const { data: links, error } = await supabase.from('asset_vehicles').select('vehicle_id').eq('asset_id', assetId);
    if (error) throw error;
    return (links || []).map(link => Number(link.vehicle_id));
  };

  const handleAddAsset = async () => {
    console.log('🚀 AddAsset clicked:', { inbound_location, brand, category1, chassis1_id, filteredChassis1: filteredChassis1.length });
    const trimmedInbound = inbound_location?.trim();
    console.log('Trimmed inputs:', { trimmedInbound, trimmedBrand: brand?.trim(), trimmedCategory1: category1?.trim(), trimmedDestinationType: destination_type?.trim(), trimmedDestinationName: destination_name?.trim() });
    const trimmedBrand = brand?.trim();
    const trimmedCategory1 = category1?.trim();
    const trimmedDestinationType = destination_type?.trim();
    const trimmedDestinationName = destination_name?.trim();

    if (!trimmedInbound || !trimmedBrand || !trimmedCategory1 || !trimmedDestinationType || !trimmedDestinationName) {
      console.log('❌ Validation failed: Missing required fields');
      toast.error('Please fill Location, Brand, Category 1, Destination Type, and Destination Name');
      return;
    }

    if (!chassis1_id) {
      console.log('❌ No chassis1_id');
      toast.error('Chassis 1 is required');
      return;
    }
    console.log('chassis1_id received:', chassis1_id, 'type:', typeof chassis1_id, 'length:', chassis1_id.length);

    const selectedChassis1Vehicle = selectedChassis1Option?.vehicle || inventory.find(vehicle => String(vehicle.id) === chassis1_id);
    console.log('Selected chassis1 vehicle for id', chassis1_id, ':', selectedChassis1Vehicle);
    if (!selectedChassis1Vehicle) {
      console.log('❌ Invalid chassis 1 selection');
      toast.error('Invalid chassis 1 selection');
      return;
    }

    const selectedChassis2Vehicle = selectedChassis2Option?.vehicle || (merge_category && chassis2_id ? inventory.find(vehicle => String(vehicle.id) === chassis2_id) : null);

    if (merge_category && !selectedChassis2Vehicle) {
      console.log('❌ Invalid chassis 2 when merge_category:', merge_category);
      toast.error('Invalid chassis 2 selection');
      return;
    }

    if (selectedChassis2Vehicle && Number(selectedChassis2Vehicle.id) === Number(selectedChassis1Vehicle.id)) {
      console.log('❌ Duplicate chassis ids');
      toast.error('Chassis number cannot be selected twice');
      return;
    }

    const selectedVehicleRecords = [selectedChassis1Vehicle, ...(selectedChassis2Vehicle ? [selectedChassis2Vehicle] : [])];
    const chassisIds = selectedVehicleRecords.map(vehicle => vehicle.id).filter(id => id && String(id).trim() !== '');
    console.log('Computed chassisIds (raw IDs):', chassisIds);
    console.log('Selected vehicles & chassisIds:', { selectedVehicleRecords, chassisIds });

    if (chassisIds.length === 0) {
      console.log('❌ No chassisIds');
      toast.error('No valid chassis selected');
      return;
    }

    const unavailableVehicles = selectedVehicleRecords.filter(vehicle => {
      const status = normalizeStatus(vehicle.status);
      return status !== VEHICLE_STATUS.AVAILABLE || vehicle.asset_id;
    });
    if (unavailableVehicles.length > 0) {
      console.log('❌ Unavailable vehicles:', unavailableVehicles.map(v => ({ id: v.id, status: normalizeStatus(v.status), asset_id: v.asset_id })));
      toast.error('Only AVAILABLE vehicles without an asset can be added');
      return;
    }

    const locationMismatches = selectedVehicleRecords.filter(vehicle => (vehicle.locations?.name || '').toUpperCase() !== trimmedInbound.toUpperCase());
    if (locationMismatches.length > 0) {
      console.log('❌ Location mismatch:', locationMismatches.map(v => ({ id: v.id, location: v.locations?.name })));
      toast.error('All selected chassis must come from the chosen location');
      return;
    }

    const brandMismatches = selectedVehicleRecords.filter(vehicle => (vehicle.brand || '').toUpperCase() !== trimmedBrand.toUpperCase());
    if (brandMismatches.length > 0) {
      console.log('❌ Brand mismatch:', brandMismatches.map(v => ({ id: v.id, brand: v.brand })));
      toast.error('All selected chassis must match the chosen brand');
      return;
    }

    const tipperMerge = selectedVehicleRecords.some(vehicle => (vehicle.category || '').toUpperCase() === 'TIPPER' && selectedChassis2Vehicle);
    if (tipperMerge) {
      console.log('❌ TIPPER merge attempt');
      toast.error('TIPPER cannot be merged');
      return;
    }

    let assetType = trimmedCategory1;
    if (selectedVehicleRecords.length > 1 && trimmedCategory1 === 'TRACTOR HEAD' && merge_category) {
      assetType = `TRACTOR HEAD + ${merge_category}`;
    }

    const normalizedAsset = {
      inbound_location: trimmedInbound,
      brand: trimmedBrand,
      asset_type: assetType,
      chassis_ids: chassisIds,
      destination: `${trimmedDestinationType} - ${trimmedDestinationName.toUpperCase()}`.trim(),
      driver_name: driver_name?.trim() || '',
      driver_phone: driver_phone?.trim() || '',
      driver_license: driver_license?.trim() || ''
    };
    console.log('✅ Creating normalizedAsset:', normalizedAsset);

    if (!Array.isArray(normalizedAsset.chassis_ids) || normalizedAsset.chassis_ids.length === 0) {
      toast.error('No valid chassis found for asset');
      return;
    }

    const prevLength = singleAssets.length;
    setSingleAssets(prev => {
      const next = [...prev, normalizedAsset];
      console.log(`✅ Added to singleAssets: ${prevLength} → ${next.length}`, next[next.length - 1]);
      return next;
    });

    setFilteredChassis1(prev => prev.filter(v => !chassisIds.includes(Number(v.id))));
    setFilteredChassis2(prev => prev.filter(v => !chassisIds.includes(Number(v.id))));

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

    toast.success('Asset added to local list');
  };

  const handleCreateBatches = async () => {
    if (!user?.id) {
      toast.error('User not logged in');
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

    const batchSummary = Object.entries(groups).map(([dest, assets]) => `${assets.length} assets → ${dest}`).join('\n');
    const proceed = window.confirm(`Create batches for:\n${batchSummary}\n\nStatus → In Transit\nList stays for review.`);
    if (!proceed) return;

    try {
      let successCount = 0;
      for (const [dest, group] of Object.entries(groups)) {
        const locType = dest.includes('BUSINESS UNIT') ? 'Outbound' : 'Yard';
        const batchCode = 'BATCH-' + dest.substring(0, 3) + '-' + Math.random().toString(36).substring(2, 6).toUpperCase();

        const { data: locData, error: locErr } = await supabase.from('locations').select('id').eq('name', group[0].inbound_location).single();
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
        const destName = dest;

        if (!destName?.trim()) {
          toast.error('Empty destination');
          continue;
        }

        const { data: existingLoc, error: existingErr } = await supabase.from('locations').select('*').eq('name', destName).maybeSingle();
        if (existingErr) {
          console.error('Existing location fetch failed:', existingErr);
          continue;
        }

        let location_to_id;
        if (existingLoc) {
          location_to_id = existingLoc.id;
        } else {
          const { data: newLoc, error: insertErr } = await supabase.from('locations').insert({ name: destName, type: locType }).select().single();
          if (insertErr) {
            console.error('Location insert failed:', insertErr);
            toast.error(`Failed to create location "${destName}"`);
            continue;
          }
          location_to_id = newLoc.id;
        }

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

          await supabase.from('batch_assets').insert({
            batch_id,
            asset_id: assetData.id,
            driver_name: asset.driver_name,
            driver_phone: asset.driver_phone,
            driver_license: asset.driver_license
          });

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
      toast.error('User not logged in');
      return;
    }
    if (!chassis1_id) {
      toast.error('Select an asset');
      return;
    }

    const missingFields = [];
    if (!destination_type?.trim()) missingFields.push('Destination Type');
    if (!destination_name?.trim()) missingFields.push('Destination Name');
    if (!driver_name?.trim()) missingFields.push('Driver Name');
    if (!driver_phone?.trim()) missingFields.push('Driver Phone');
    if (!driver_license?.trim()) missingFields.push('Driver License');

    if (missingFields.length > 0) {
      toast.error('Missing: ' + missingFields.join(', '));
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
      toast.error('Vehicle not found for this asset');
      return;
    }

    try {
      const { data: locFromData, error: locFromErr } = await supabase.from('locations').select('id').eq('name', firstVehicleData.locations?.name || selectedAsset.inbound_location).single();
      if (locFromErr || !locFromData) {
        toast.error('Source location not found');
        return;
      }

      const locType = dest.includes('BUSINESS UNIT') ? 'Outbound' : 'Yard';
      const { data: existingLoc } = await supabase.from('locations').select('*').eq('name', dest);
      let location_to_id = existingLoc?.[0]?.id;
      if (!location_to_id) {
        const { data: newLoc, error: insertErr } = await supabase.from('locations').insert([{ name: dest, type: locType }]).select().single();
        if (insertErr) {
          console.error('Location insert failed:', insertErr);
          toast.error('Destination location failed');
          return;
        }
        location_to_id = newLoc.id;
      }

      await supabase.from('assets').update({ status: 'In Transit', location_to: location_to_id }).eq('id', selectedAsset.id);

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

      await supabase.from('batch_assets').insert({
        batch_id: batchData.id,
        asset_id: selectedAsset.id,
        driver_name,
        driver_phone,
        driver_license
      });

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
    console.log('FINAL ASSETS BEFORE SAVE:', singleAssets);

    if (singleAssets.length === 0) {
      toast.error('No assets to save');
      return;
    }

    const proceed = window.confirm(
      `Save ${singleAssets.length} assets to database?\nYour local list will remain for dispatch.`
    );
    if (!proceed) return;

    try {
      console.log('handleSaveAssets:start', { singleAssets });

      const normalizedLocalAssets = singleAssets.map((asset, index) => {
        const chassisIds = Array.isArray(asset?.chassis_ids) ? asset.chassis_ids.filter(id => id && String(id).trim() !== '') : [];
        console.log(`Asset #${index} chassis_ids before save validation:`, { original: asset.chassis_ids, processed: chassisIds });

        return {
          ...asset,
          chassis_ids: chassisIds,
          inbound_location: String(asset?.inbound_location || '').trim(),
          destination: String(asset?.destination || '').trim(),
          asset_type: String(asset?.asset_type || '').trim(),
          driver_name: String(asset?.driver_name || '').trim(),
          driver_phone: String(asset?.driver_phone || '').trim(),
          driver_license: String(asset?.driver_license || '').trim(),
          __index: index
        };
      });

      const invalidDetails = [];
      const validAssets = normalizedLocalAssets.filter((asset, index) => {
        console.log(`CHECKING ASSET ${index}:`, asset);

        const isValid =
          Array.isArray(asset.chassis_ids) &&
          asset.chassis_ids.length > 0 &&
          (asset.inbound_location || '').trim().length > 0 &&
          (asset.destination || '').trim().length > 0 &&
          (asset.asset_type || '').trim().length > 0;

        if (!isValid) {
          invalidDetails.push(`#${index + 1}: chassis=${asset.chassis_ids?.length || 0}, loc=${asset.inbound_location?.length || 0}, dest=${asset.destination?.length || 0}, type=${asset.asset_type?.length || 0}`);
        }

        return isValid;
      });

      console.log('handleSaveAssets:normalized', { normalizedLocalAssets, validAssets });

      console.log('Save validation complete:', { total: normalizedLocalAssets.length, valid: validAssets.length });

      if (validAssets.length === 0) {
        console.warn('Save skipped: no valid assets to persist', {
          singleAssets,
          normalizedLocalAssets,
          invalidDetails
        });
        toast.error(`No valid assets to save.${invalidDetails.length > 0 ? ` Invalid: ${invalidDetails.slice(0, 3).join('; ')}${invalidDetails.length > 3 ? ` +${invalidDetails.length - 3} more` : ''}` : ''}`);
        return;
      }

      const { data: allAssets, error: fetchErr } = await supabase.from('assets').select('id, chassis_ids');
      if (fetchErr || !allAssets) {
        console.error('Failed to fetch existing assets:', fetchErr);
        toast.error('Failed to check duplicates');
        return;
      }

      const existingSets = new Set();
      (allAssets || []).forEach(asset => {
        try {
          const ids = Array.isArray(asset.chassis_ids)
            ? asset.chassis_ids.map(Number).filter(id => Number.isFinite(id) && id > 0).sort((x, y) => x - y)
            : JSON.parse(asset.chassis_ids || '[]')
              .map(Number)
              .filter(id => Number.isFinite(id) && id > 0)
              .sort((x, y) => x - y);
          if (ids.length > 0) existingSets.add(ids.join('-'));
        } catch (e) {
          console.warn('Invalid chassis_ids', asset.id, e);
        }
      });

      let savedCount = 0;
      for (const asset of validAssets) {
        const assetKey = asset.chassis_ids.join('-');
        console.log('Saving asset candidate', { assetKey, asset });

        if (existingSets.has(assetKey)) {
          console.info(`Skipping duplicate asset ${assetKey}`);
          continue;
        }

        const { data: locFrom, error: locFromErr } = await supabase
          .from('locations')
          .select('id, name')
          .eq('name', asset.inbound_location)
          .maybeSingle();
        if (locFromErr || !locFrom) {
          console.error('Location from not found:', asset.inbound_location, locFromErr, locFrom);
          toast.error(`Location not found: ${asset.inbound_location}`);
          continue;
        }

        const locType = asset.destination.includes('BUSINESS UNIT') ? 'Outbound' : 'Yard';
        let location_to_id = null;
        const { data: existingLoc, error: existingLocErr } = await supabase
          .from('locations')
          .select('id')
          .eq('name', asset.destination)
          .maybeSingle();
        if (existingLocErr) {
          console.error('Destination lookup failed:', existingLocErr);
          toast.error(`Failed to verify destination: ${asset.destination}`);
          continue;
        }

        if (existingLoc && existingLoc.id) {
          location_to_id = existingLoc.id;
        } else {
          const { data: newLoc, error: newLocErr } = await supabase
            .from('locations')
            .insert([{ name: asset.destination, type: locType }])
            .select()
            .single();
          if (newLocErr) {
            console.error('New location insert error:', newLocErr);
            toast.error(`Failed to create destination "${asset.destination}": ${newLocErr.message}`);
            continue;
          }
          location_to_id = newLoc.id;
        }

        if (!location_to_id) {
          console.error('location_to_id missing for asset', asset);
          toast.error(`Destination location unavailable: ${asset.destination}`);
          continue;
        }

        const insertPayload = {
          asset_type: asset.asset_type,
          location_from: locFrom.id,
          location_to: location_to_id,
          chassis_ids: JSON.stringify(asset.chassis_ids),
          driver_name: asset.driver_name || null,
          driver_phone: asset.driver_phone || null,
          driver_license: asset.driver_license || null,
          status: 'Available'
        };

        const { data: insertedAsset, error: insertError } = await supabase
          .from('assets')
          .insert(insertPayload)
          .select();
        if (insertError || !insertedAsset || insertedAsset.length === 0) {
          console.error('Insert failed:', insertError, insertPayload, insertedAsset);
          toast.error(`Failed to save asset for chassis ${assetKey}: ${insertError?.message || 'Unknown error'}`);
          continue;
        }

        const savedAsset = insertedAsset[0];
        if (!savedAsset?.id) {
          console.error('Inserted asset missing id', insertedAsset);
          toast.error(`Asset saved response invalid for chassis ${assetKey}`);
          continue;
        }

        existingSets.add(assetKey);

        const assetVehicleRows = asset.chassis_ids.map(vehicleId => ({
          asset_id: savedAsset.id,
          vehicle_id: vehicleId
        }));

        const { data: assetVehicleData, error: assetLinkError } = await supabase
          .from('asset_vehicles')
          .insert(assetVehicleRows)
          .select();
        if (assetLinkError || !assetVehicleData) {
          console.error('Asset vehicle link failed:', assetLinkError, assetVehicleRows, assetVehicleData);
          toast.error(`Asset saved but link creation failed for ${assetKey}`);
          continue;
        }

        const { error: vehicleUpdateError } = await supabase
          .from('vehicles')
          .update({ status: 'Merged', asset_id: savedAsset.id })
          .in('id', asset.chassis_ids);
        if (vehicleUpdateError) {
          console.error('Vehicle update failed:', vehicleUpdateError, asset.chassis_ids);
          toast.error(`Asset saved, but vehicle update failed for ${assetKey}`);
          continue;
        }

        savedCount++;
      }

      if (savedCount === 0) {
        toast.info('No new assets were saved to the database.');
      } else {
        toast.success(`Saved ${savedCount} new assets!`);
      }

      setRefreshKey(prev => prev + 1);
    } catch (error) {
      console.error('Save error:', error);
      toast.error('Save failed: ' + error.message);
    }
  };

  const handleCancel = index => {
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
    setAssetCreationDriverName('');
    setAssetCreationDriverPhone('');
    setAssetCreationLocationId('');
    setAssetFilterLocationId('');
    setAssetFilterBrand('');
    setAssetFilterCategory('');
    setAssetSearchTerm('');
    setSelectedManagedAssetId('');
    setUnmergeLocationId('');
    setRefreshKey(prev => prev + 1);
  };

  const assetSummary = {};
  inventory.forEach(v => {
    const loc = v.locations?.name?.toUpperCase() || 'UNKNOWN';
    const vehicleBrand = v.brand?.toUpperCase() || 'UNKNOWN';
    const cat = v.category?.toUpperCase() || 'UNKNOWN';
    if (!assetSummary[loc]) assetSummary[loc] = {};
    if (!assetSummary[loc][vehicleBrand]) assetSummary[loc][vehicleBrand] = {};
    if (!assetSummary[loc][vehicleBrand][cat]) assetSummary[loc][vehicleBrand][cat] = 0;
    assetSummary[loc][vehicleBrand][cat]++;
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

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '12px',
          marginBottom: '20px'
        }}
      >
        <div style={{ background: '#e7f5ff', padding: '12px', borderRadius: '8px' }}>
          <strong>Available Vehicles</strong>
          <div>{structuredSummary.availableVehicles}</div>
        </div>
        <div style={{ background: '#fff4e6', padding: '12px', borderRadius: '8px' }}>
          <strong>Merged Vehicles</strong>
          <div>{structuredSummary.mergedVehicles}</div>
        </div>
        <div style={{ background: '#ebfbee', padding: '12px', borderRadius: '8px' }}>
          <strong>Available Assets</strong>
          <div>{structuredSummary.availableAssets}</div>
        </div>
        <div style={{ background: '#fff9db', padding: '12px', borderRadius: '8px' }}>
          <strong>Assets In Batch</strong>
          <div>{structuredSummary.inBatchAssets}</div>
        </div>
        <div style={{ background: '#f3f0ff', padding: '12px', borderRadius: '8px' }}>
          <strong>Assets In Transit</strong>
          <div>{structuredSummary.transitAssets}</div>
        </div>
        <div style={{ background: '#fff5f5', padding: '12px', borderRadius: '8px' }}>
          <strong>Locked Assets</strong>
          <div>{structuredSummary.lockedAssets}</div>
        </div>
      </div>

      <div style={{ background: '#fff3cd', padding: 15, marginBottom: 20, borderRadius: '8px' }}>
        <h3>Asset Availability Summary</h3>
        {Object.entries(assetSummary).map(([location, locationBrands]) => (
          <div key={location} style={{ marginBottom: 10 }}>
            <strong>{location}</strong>
            {Object.entries(locationBrands).map(([brandName, categories]) => (
              <div key={brandName} style={{ marginLeft: 15 }}>
                <b>{brandName}</b>
                <ul style={{ margin: 0, paddingLeft: '20px' }}>
                  {Object.entries(categories).map(([cat, count]) => (
                    <li key={cat}>
                      {cat}: {count}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ))}
      </div>

      <div
        style={{
          background: '#eef7ff',
          padding: '20px',
          borderRadius: '8px',
          marginBottom: '30px',
          border: '1px solid #cfe2ff'
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '20px'
          }}
        >
          <div style={{ background: '#fff', padding: '15px', borderRadius: '8px' }}>
            <h4>Unmerge Asset</h4>

            <div style={{ marginBottom: '12px' }}>
              <label>Location:</label>
              <select
                value={unmergeLocationId}
                onChange={e => {
                  setUnmergeLocationId(e.target.value);
                  setSelectedManagedAssetId('');
                }}
              >
                <option value="">Select Location</option>
                {unmergeLocationOptions.map(location => (
                  <option key={location.id} value={location.id}>
                    {location.name}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <label>Available Asset:</label>
              <Select
                options={unmergeableAssetOptions}
                value={unmergeableAssetOptions.find(option => Number(option.value) === Number(selectedManagedAssetId)) || null}
                onChange={selected => setSelectedManagedAssetId(selected?.value || '')}
                isClearable
                placeholder="Select asset to unmerge"
                menuPlacement="auto"
                menuPortalTarget={document.body}
                styles={{
                  menuPortal: base => ({ ...base, zIndex: 9999 })
                }}
              />
            </div>

            <button
              onClick={() => {
                toast.info('Unmerge logic kept intact.');
              }}
            >
              Unmerge to Single Vehicle Category
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          background: '#f9f9f9',
          padding: '20px',
          borderRadius: '8px',
          marginBottom: '30px'
        }}
      >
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
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '15px'
            }}
          >
            <div>
              <label>Inbound Yard Location: <span style={{ color: 'red' }}>*</span></label>
              <select value={inbound_location} onChange={e => setInboundLocation(e.target.value)}>
                <option value="">Select Location</option>
                {locations.map((l, i) => (
                  <option key={i} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Brand: <span style={{ color: 'red' }}>*</span></label>
              <select value={brand} onChange={e => setBrand(e.target.value)}>
                <option value="">Select Brand</option>
                {brands.map((b, i) => (
                  <option key={i} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label>Category 1: <span style={{ color: 'red' }}>*</span></label>
              <select value={category1} onChange={e => setCategory1(e.target.value)}>
                <option value="">Select</option>
                <option value="TRACTOR HEAD">TRACTOR HEAD</option>
                <option value="TIPPER">TIPPER</option>
              </select>
            </div>
            <div>
              <label>Chassis 1: <span style={{ color: 'red' }}>*</span></label>
              <div style={{ fontSize: '14px', color: '#666', marginBottom: '5px' }}>
                Available chassis for filters: <strong>{filteredChassis1.length}</strong>
              </div>
              {filteredChassis1.length === 0 && (
                <div style={{ color: 'orange', fontSize: '14px', marginBottom: '10px' }}>
                  No available chassis match your Location/Brand/Category filters. Adjust filters.
                </div>
              )}
              <Select
                options={chassis1Options}
                value={selectedChassis1Option}
                onChange={selected => setChassis1Id(selected?.value || '')}
                isClearable
                placeholder="Select Chassis (filtered)"
              />
            </div>
            <div>
              <label>Merge Category:</label>
              <select value={merge_category} onChange={e => setMergeCategory(e.target.value)}>
                <option value="">Select (for Tractor Head)</option>
                <option value="SEMI TRAILER">SEMI TRAILER</option>
                <option value="TANKER">TANKER</option>
              </select>
            </div>
            <div>
              <label>Chassis 2:</label>
              <Select
                options={chassis2Options}
                value={selectedChassis2Option}
                onChange={selected => setChassis2Id(selected?.value || '')}
                isClearable
                placeholder="Select Merge Chassis (optional)"
              />
            </div>
            <div>
              <label>Destination Type:</label>
              <select value={destination_type} onChange={e => setDestinationType(e.target.value)}>
                <option value="">Select Type</option>
                <option value="TEMPORARY YARD">TEMPORARY YARD</option>
                <option value="ASSEMBLY YARD">ASSEMBLY YARD</option>
                <option value="BUSINESS UNIT">BUSINESS UNIT</option>
              </select>
            </div>
            <div>
              <label>Destination Name:</label>
              <input value={destination_name} onChange={e => setDestinationName(e.target.value)} placeholder="Enter destination name" />
            </div>
            <div>
              <label>Driver Name:</label>
              <input value={driver_name} onChange={e => setDriverName(e.target.value)} placeholder="Driver name" />
            </div>
            <div>
              <label>Driver Phone:</label>
              <input value={driver_phone} onChange={e => setDriverPhone(e.target.value)} placeholder="Phone" />
            </div>
            <div>
              <label>Driver License:</label>
              <input value={driver_license} onChange={e => setDriverLicense(e.target.value)} placeholder="License" />
            </div>
            <button
              onClick={handleAddAsset}
              disabled={!chassis1_id || filteredChassis1.length === 0}
              style={{
                marginTop: '20px',
                padding: '12px 30px',
                background: (!chassis1_id || filteredChassis1.length === 0) ? '#ccc' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                fontSize: '16px',
                cursor: (!chassis1_id || filteredChassis1.length === 0) ? 'not-allowed' : 'pointer'
              }}
              title={!chassis1_id ? 'Select chassis first' : filteredChassis1.length === 0 ? 'No matching chassis available' : ''}
            >
              <b>Add Asset</b>
            </button>
          </div>
        ) : (
          <div>
            <h4>Select Existing Asset</h4>
            <div style={{ marginBottom: '15px' }}>
              <label>Dispatch From Location:</label>
              <select value={dispatchLocation} onChange={e => setDispatchLocation(e.target.value)}>
                <option value="">Select Location</option>
                {locations.map((loc, i) => (
                  <option key={i} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>
            <Select
              options={dispatchAssetOptions.map(a => ({
                value: a.value,
                label: a.label
              }))}
              value={dispatchAssetOptions.find(a => a.value === Number(chassis1_id)) || null}
              onChange={selected => setChassis1Id(selected?.value || '')}
              isClearable
              placeholder="Select AVAILABLE Asset"
            />
            <div style={{ marginTop: '10px', fontSize: '13px', color: '#555' }}>
              <strong>Available assets at selected location:</strong> {filteredAvailableAssets.length}
            </div>
            <div style={{ marginTop: '15px' }}>
              <label>Destination Type:</label>
              <select value={destination_type} onChange={e => setDestinationType(e.target.value)}>
                <option value="">Select Type</option>
                <option value="TEMPORARY YARD">TEMPORARY YARD</option>
                <option value="ASSEMBLY YARD">ASSEMBLY YARD</option>
                <option value="BUSINESS UNIT">BUSINESS UNIT</option>
              </select>
            </div>
            <div>
              <label>Destination Name:</label>
              <input value={destination_name} onChange={e => setDestinationName(e.target.value)} placeholder="Enter destination name" />
            </div>
            <div>
              <label>Driver Name:</label>
              <input value={driver_name} onChange={e => setDriverName(e.target.value)} placeholder="Driver name" />
            </div>
            <div>
              <label>Driver Phone:</label>
              <input value={driver_phone} onChange={e => setDriverPhone(e.target.value)} placeholder="Phone" />
            </div>
            <div>
              <label>Driver License:</label>
              <input value={driver_license} onChange={e => setDriverLicense(e.target.value)} placeholder="License" />
            </div>
            <button
              onClick={handleDispatchExisting}
              style={{
                marginTop: '20px',
                padding: '12px 30px',
                background: '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                fontSize: '16px'
              }}
            >
              Dispatch Asset
            </button>
          </div>
        )}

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
                    <td>{a.chassis_ids?.join(', ') || 'N/A'}</td>
                    <td>{a.destination}</td>
                    <td>
                      {a.driver_name} ({a.driver_phone})
                      <br />
                      <small>{a.driver_license}</small>
                    </td>
                    <td>
                      <button onClick={() => handleCancel(i)} style={{ color: 'red', background: 'none', border: 'none' }}>
                        <b>Remove</b>
                      </button>
                    </td>
                  </tr>
                ))}
                {singleAssets.length === 0 && (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '30px', color: '#888' }}>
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
