import React, { useEffect, useMemo, useState } from 'react';
import { supabase } from '../supabaseClient';
import { toast, ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import Papa from 'papaparse';

const CHASSIS_REGEX = /^[A-Z0-9]{17}$/;
const CATEGORY_OPTIONS = [
    'TRACTOR HEAD',
    'SEMI TRAILER',
    'TANKER',
    'TIPPER',
    'OTHERS'
];

const normalizeValue = (value) => (value ?? '').toString().trim();
const normalizeUpper = (value) => normalizeValue(value).toUpperCase();

const normalizeManualItem = ({ vesselName, inboundYard, brand, category, chassisNumber }) => ({
    vesselName: normalizeValue(vesselName),
    inboundYard: normalizeValue(inboundYard),
    brand: normalizeUpper(brand),
    category: normalizeUpper(category),
    chassisNumber: normalizeUpper(chassisNumber)
});

const InventoryManager = () => {
    const [activeTab, setActiveTab] = useState('inventory');
    const [vesselName, setVesselName] = useState(localStorage.getItem('vesselName') || '');
    const [inboundYard, setInboundYard] = useState(localStorage.getItem('inboundYard') || '');
    const [brand, setBrand] = useState(localStorage.getItem('brand') || '');
    const [category, setCategory] = useState(localStorage.getItem('category') || '');
    const [chassisNumber, setChassisNumber] = useState('');
    const [inventoryList, setInventoryList] = useState([]);
    const [yards, setYards] = useState([]);
    const [brands, setBrands] = useState([]);
    const [allInventory, setAllInventory] = useState([]);
    const [allAssets, setAllAssets] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [csvFileName, setCsvFileName] = useState('');
    const [csvErrors, setCsvErrors] = useState([]);

    const existingChassisSet = useMemo(() => {
        return new Set(
            (allInventory || [])
                .map((vehicle) => normalizeUpper(vehicle?.chassis_number))
                .filter(Boolean)
        );
    }, [allInventory]);

    useEffect(() => {
        fetchData();
    }, []);

    useEffect(() => {
        localStorage.setItem('vesselName', vesselName);
    }, [vesselName]);

    useEffect(() => {
        localStorage.setItem('brand', brand);
    }, [brand]);

    useEffect(() => {
        localStorage.setItem('inboundYard', inboundYard);
    }, [inboundYard]);

    useEffect(() => {
        localStorage.setItem('category', category);
    }, [category]);

    const fetchData = async ({ silent = false } = {}) => {
        if (silent) {
            setRefreshing(true);
        } else {
            setLoading(true);
        }

        try {
            const [
                { data: locationsData, error: locationsError },
                { data: inventoryData, error: inventoryError },
                { data: assetsData, error: assetsError }
            ] = await Promise.all([
                supabase.from('locations').select('id, name').order('name'),
                supabase.from('vehicles').select('*').order('id', { ascending: false }),
                supabase.from('assets').select(`
          *,
          asset_vehicles (
            asset_id,
            vehicle_id,
            vehicles (
              id,
              chassis_number,
              brand,
              category,
              status,
              asset_id
            )
          )
        `)
            ]);

            if (locationsError) throw locationsError;
            if (inventoryError) throw inventoryError;
            if (assetsError) throw assetsError;

            const vehicleRows = inventoryData || [];

            setYards(
                (locationsData || [])
                    .map((location) => normalizeValue(location?.name))
                    .filter(Boolean)
            );
            setAllInventory(vehicleRows);
            setBrands(
                [...new Set(vehicleRows.map((vehicle) => normalizeUpper(vehicle?.brand)).filter(Boolean))]
            );
            setAllAssets(assetsData || []);
        } catch (err) {
            console.error(err);
            toast.error('Failed to fetch data');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const validateInventoryItem = (item, options = {}) => {
        const normalizedItem = normalizeManualItem(item);
        const errors = [];
        const {
            includePendingList = true,
            pendingSet = new Set(),
            existingSet = existingChassisSet
        } = options;

        if (!normalizedItem.vesselName) errors.push('Vessel name is required');
        if (!normalizedItem.inboundYard) errors.push('Inbound location is required');
        if (!normalizedItem.brand) errors.push('Brand is required');
        if (!normalizedItem.category) errors.push('Category is required');
        if (!normalizedItem.chassisNumber) {
            errors.push('Chassis number is required');
        } else if (!CHASSIS_REGEX.test(normalizedItem.chassisNumber)) {
            errors.push('Chassis number must be exactly 17 alphanumeric characters');
        }

        if (normalizedItem.chassisNumber) {
            if (includePendingList) {
                const duplicatePending = inventoryList.some(
                    (entry) => normalizeUpper(entry.chassisNumber) === normalizedItem.chassisNumber
                );
                if (duplicatePending) {
                    errors.push('Duplicate chassis number in current list');
                }
            }

            if (pendingSet.has(normalizedItem.chassisNumber)) {
                errors.push('Duplicate chassis number in CSV');
            }

            if (existingSet.has(normalizedItem.chassisNumber)) {
                errors.push('Chassis number already exists in database');
            }
        }

        return {
            normalizedItem,
            errors
        };
    };

    const handleAddInventory = () => {
        const { normalizedItem, errors } = validateInventoryItem({
            vesselName,
            inboundYard,
            brand,
            category,
            chassisNumber
        });

        if (errors.length > 0) {
            toast.error(errors[0]);
            return;
        }

        setInventoryList((prev) => [...prev, normalizedItem]);
        setCsvErrors([]);
        setChassisNumber('');
        toast.success('Vehicle added to preview list');
    };

    const handleRemoveInventory = (indexToRemove) => {
        setInventoryList((prev) => prev.filter((_, index) => index !== indexToRemove));
    };

    const handleSaveInventory = async () => {
        if (!inventoryList.length) {
            toast.info('No inventory to save');
            return;
        }

        setSaving(true);

        try {
            const pendingChassis = inventoryList
                .map((item) => normalizeUpper(item.chassisNumber))
                .filter(Boolean);

            const { data: latestVehicles, error: latestVehiclesError } = await supabase
                .from('vehicles')
                .select('chassis_number')
                .in('chassis_number', pendingChassis);

            if (latestVehiclesError) throw latestVehiclesError;

            const latestExistingSet = new Set(
                (latestVehicles || [])
                    .map((vehicle) => normalizeUpper(vehicle?.chassis_number))
                    .filter(Boolean)
            );

            const revalidatedErrors = [];
            const seen = new Set();

            inventoryList.forEach((item, index) => {
                const { errors } = validateInventoryItem(item, {
                    includePendingList: false,
                    pendingSet: seen,
                    existingSet: latestExistingSet
                });

                if (errors.length > 0) {
                    revalidatedErrors.push(`Row ${index + 1}: ${errors.join(', ')}`);
                }

                seen.add(normalizeUpper(item.chassisNumber));
            });

            if (revalidatedErrors.length > 0) {
                setCsvErrors(revalidatedErrors);
                toast.error('Some vehicles already exist. Remove duplicates and try again.');
                await fetchData({ silent: true });
                return;
            }

            const yardNames = [...new Set(
                inventoryList
                    .map((item) => normalizeValue(item.inboundYard))
                    .filter(Boolean)
            )];

            const { data: locationRows, error: locationsLookupError } = await supabase
                .from('locations')
                .select('id, name')
                .in('name', yardNames);

            if (locationsLookupError) throw locationsLookupError;

            const locationMap = new Map(
                (locationRows || []).map((location) => [normalizeValue(location.name), location.id])
            );

            const missingYards = yardNames.filter((yard) => !locationMap.has(yard));
            if (missingYards.length > 0) {
                toast.error(`Unknown inbound yard(s): ${missingYards.join(', ')}`);
                return;
            }

            const inserts = inventoryList.map((item) => ({
                vessel_name: normalizeValue(item.vesselName),
                brand: normalizeUpper(item.brand),
                category: normalizeUpper(item.category),
                type: normalizeUpper(item.category),
                chassis_number: normalizeUpper(item.chassisNumber),
                location_id: locationMap.get(normalizeValue(item.inboundYard)),
                status: 'Available',
                asset_id: null
            }));

            const { error } = await supabase.from('vehicles').insert(inserts);

            if (error) throw error;

            toast.success(`${inserts.length} vehicle(s) saved successfully`);
            setInventoryList([]);
            setCsvFileName('');
            setCsvErrors([]);
            setChassisNumber('');
            await fetchData({ silent: true });
        } catch (err) {
            console.error(err);

            if (err?.message?.toLowerCase().includes('duplicate key value')) {
                const latestChassis = inventoryList
                    .map((item) => normalizeUpper(item.chassisNumber))
                    .filter(Boolean);

                const { data: duplicateRows } = await supabase
                    .from('vehicles')
                    .select('chassis_number')
                    .in('chassis_number', latestChassis);

                const duplicateSet = new Set(
                    (duplicateRows || [])
                        .map((vehicle) => normalizeUpper(vehicle?.chassis_number))
                        .filter(Boolean)
                );

                const duplicateErrors = inventoryList
                    .map((item, index) =>
                        duplicateSet.has(normalizeUpper(item.chassisNumber))
                            ? `Row ${index + 1}: Chassis number already exists in database`
                            : null
                    )
                    .filter(Boolean);

                if (duplicateErrors.length > 0) {
                    setCsvErrors(duplicateErrors);
                }

                toast.error('Duplicate chassis number found in database. Preview updated with errors.');
                await fetchData({ silent: true });
            } else {
                toast.error(err?.message || 'Failed to save inventory');
            }
        } finally {
            setSaving(false);
        }
    };

    const handleCSVUpload = (event) => {
        const file = event.target.files?.[0];
        if (!file) return;

        setCsvFileName(file.name);

        Papa.parse(file, {
            header: true,
            skipEmptyLines: true,
            complete: (results) => {
                const parsedRows = Array.isArray(results.data) ? results.data : [];
                const nextRows = [];
                const errors = [];
                const csvSeen = new Set();

                parsedRows.forEach((row, index) => {
                    const item = {
                        vesselName: row.vessel_name,
                        inboundYard: row.inbound_location,
                        brand: row.brand,
                        category: row.category,
                        chassisNumber: row.chassis_number
                    };

                    const { normalizedItem, errors: rowErrors } = validateInventoryItem(item, {
                        includePendingList: true,
                        pendingSet: csvSeen
                    });

                    if (rowErrors.length > 0) {
                        errors.push(`Row ${index + 2}: ${rowErrors.join(', ')}`);
                        return;
                    }

                    csvSeen.add(normalizedItem.chassisNumber);
                    nextRows.push(normalizedItem);
                });

                if (results.errors?.length) {
                    results.errors.forEach((error) => {
                        errors.push(
                            `CSV parse error${typeof error.row === 'number' ? ` at row ${error.row + 1}` : ''}: ${error.message}`
                        );
                    });
                }

                setCsvErrors(errors);

                if (nextRows.length > 0) {
                    setInventoryList((prev) => [...prev, ...nextRows]);
                    toast.success(`${nextRows.length} valid row(s) added to preview`);
                }

                if (errors.length > 0) {
                    toast.error(`${errors.length} invalid row(s) found in CSV`);
                }

                if (!nextRows.length && !errors.length) {
                    toast.info('No valid rows found in CSV');
                }

                event.target.value = '';
            },
            error: (error) => {
                console.error(error);
                setCsvErrors([`CSV parse failed: ${error.message}`]);
                toast.error('Failed to read CSV file');
                event.target.value = '';
            }
        });
    };

    const handleRefresh = async () => {
        await fetchData({ silent: true });
        toast.success('Data refreshed');
    };

    if (loading) {
        return <div>Loading...</div>;
    }

    return (
        <div style={{ maxWidth: '1400px', margin: '0 auto', padding: '20px' }}>
            <h2>Inventory Manager</h2>

            <div style={{ marginBottom: '20px' }}>
                <button
                    onClick={() => setActiveTab('inventory')}
                    style={{
                        marginRight: '10px',
                        padding: '10px 20px',
                        background: activeTab === 'inventory' ? '#28a745' : '#6c757d',
                        color: 'white',
                        border: 'none',
                        borderRadius: '5px'
                    }}
                >
                    Inventory List
                </button>
                <button
                    onClick={() => setActiveTab('assets')}
                    style={{
                        marginRight: '10px',
                        padding: '10px 20px',
                        background: activeTab === 'assets' ? '#28a745' : '#6c757d',
                        color: 'white',
                        border: 'none',
                        borderRadius: '5px'
                    }}
                >
                    Asset List
                </button>
                <button
                    onClick={handleRefresh}
                    disabled={refreshing}
                    style={{
                        padding: '10px 20px',
                        background: '#007bff',
                        color: 'white',
                        border: 'none',
                        borderRadius: '5px',
                        opacity: refreshing ? 0.7 : 1
                    }}
                >
                    {refreshing ? 'Refreshing...' : '🔄 Refresh'}
                </button>
            </div>

            {activeTab === 'inventory' && (
                <>
                    <div
                        style={{
                            display: 'grid',
                            gridTemplateColumns: 'repeat(auto-fit,minmax(220px,1fr))',
                            gap: '15px',
                            marginBottom: '20px',
                            padding: '15px',
                            background: '#f9f9f9',
                            borderRadius: '8px'
                        }}
                    >
                        <div>
                            <label>Vessel Name</label>
                            <input
                                type="text"
                                value={vesselName}
                                onChange={(e) => setVesselName(e.target.value)}
                                placeholder="Vessel"
                            />
                        </div>

                        <div>
                            <label>Inbound Yard</label>
                            <input
                                type="text"
                                value={inboundYard}
                                onChange={(e) => setInboundYard(e.target.value)}
                                placeholder="Yard"
                                list="yard-options"
                            />
                            <datalist id="yard-options">
                                {yards.map((yard, index) => (
                                    <option key={index} value={yard} />
                                ))}
                            </datalist>
                        </div>

                        <div>
                            <label>Brand</label>
                            <input
                                type="text"
                                value={brand}
                                onChange={(e) => setBrand(normalizeUpper(e.target.value))}
                                list="brand-options"
                                placeholder="Brand"
                            />
                            <datalist id="brand-options">
                                {brands.map((item, index) => (
                                    <option key={index} value={item} />
                                ))}
                            </datalist>
                        </div>

                        <div>
                            <label>Category</label>
                            <select value={category} onChange={(e) => setCategory(normalizeUpper(e.target.value))}>
                                <option value="">Select</option>
                                {CATEGORY_OPTIONS.map((option) => (
                                    <option key={option} value={option}>
                                        {option}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div>
                            <label>Chassis Number</label>
                            <input
                                type="text"
                                value={chassisNumber}
                                onChange={(e) =>
                                    setChassisNumber(
                                        e.target.value
                                            .toUpperCase()
                                            .replace(/[^A-Z0-9]/g, '')
                                            .slice(0, 17)
                                    )
                                }
                                maxLength={17}
                                placeholder="17-character chassis number"
                            />
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: '10px' }}>
                            <button
                                onClick={handleAddInventory}
                                style={{
                                    background: '#007bff',
                                    color: 'white',
                                    padding: '10px',
                                    borderRadius: '6px',
                                    border: 'none'
                                }}
                            >
                                Add
                            </button>

                            <button
                                onClick={handleSaveInventory}
                                disabled={saving || inventoryList.length === 0}
                                style={{
                                    background: '#28a745',
                                    color: 'white',
                                    padding: '10px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    opacity: saving || inventoryList.length === 0 ? 0.7 : 1
                                }}
                            >
                                {saving ? 'Saving...' : 'Save Inventory'}
                            </button>

                            <label
                                style={{
                                    background: '#ffc107',
                                    color: 'black',
                                    padding: '6px',
                                    borderRadius: '5px',
                                    textAlign: 'center',
                                    cursor: 'pointer'
                                }}
                            >
                                Upload CSV {csvFileName ? `(${csvFileName})` : ''}
                                <input type="file" accept=".csv" onChange={handleCSVUpload} style={{ display: 'none' }} />
                            </label>
                        </div>
                    </div>

                    {csvErrors.length > 0 && (
                        <div
                            style={{
                                marginBottom: '20px',
                                padding: '15px',
                                background: '#fff3cd',
                                border: '1px solid #ffe69c',
                                borderRadius: '8px'
                            }}
                        >
                            <h4 style={{ marginTop: 0 }}>CSV / Validation Errors</h4>
                            <ul style={{ margin: 0, paddingLeft: '20px' }}>
                                {csvErrors.map((error, index) => (
                                    <li key={`${error}-${index}`}>{error}</li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {inventoryList.length > 0 && (
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead style={{ background: '#f1f1f1' }}>
                                <tr>
                                    <th>Vessel</th>
                                    <th>Yard</th>
                                    <th>Brand</th>
                                    <th>Category</th>
                                    <th>Chassis #</th>
                                    <th>Action</th>
                                </tr>
                            </thead>
                            <tbody>
                                {inventoryList.map((item, index) => (
                                    <tr key={`${item.chassisNumber}-${index}`} style={{ textAlign: 'center', borderBottom: '1px solid #ddd' }}>
                                        <td>{item.vesselName}</td>
                                        <td>{item.inboundYard}</td>
                                        <td>{item.brand}</td>
                                        <td>{item.category}</td>
                                        <td>{item.chassisNumber}</td>
                                        <td>
                                            <button
                                                onClick={() => handleRemoveInventory(index)}
                                                style={{
                                                    background: '#dc3545',
                                                    color: 'white',
                                                    padding: '6px 12px',
                                                    borderRadius: '5px',
                                                    border: 'none'
                                                }}
                                            >
                                                Remove
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </>
            )}

            {activeTab === 'assets' && (
                <div>
                    {allAssets.length === 0 ? (
                        <p>No assets found</p>
                    ) : (
                        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                            <thead style={{ background: '#f1f1f1' }}>
                                <tr>
                                    <th>ID</th>
                                    <th>Type</th>
                                    <th>Chassis IDs</th>
                                    <th>Vehicles</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {allAssets.map((asset) => (
                                    <tr key={asset.id} style={{ textAlign: 'center', borderBottom: '1px solid #ddd' }}>
                                        <td>{asset.id}</td>
                                        <td>{asset.asset_type}</td>
                                        <td>{asset.chassis_ids}</td>
                                        <td>
                                            {asset.asset_vehicles?.length
                                                ? asset.asset_vehicles.map((assetVehicle) => (
                                                    <div key={assetVehicle.vehicle_id}>
                                                        {assetVehicle.vehicles?.chassis_number || assetVehicle.vehicle_id} ({assetVehicle.vehicles?.status || 'Unknown'})
                                                    </div>
                                                ))
                                                : 'N/A'}
                                        </td>
                                        <td>{asset.status}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    )}
                </div>
            )}

            <ToastContainer position="top-right" autoClose={3000} />
        </div>
    );
};

export default InventoryManager;
