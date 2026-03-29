import { supabase } from './supabaseClient.js'; // adjust path if needed
// import toast from 'react-hot-toast'; // if using React toast, else comment

// Example: replace with your actual newAssets array
const newAssets = [
    {
        asset_type: 'TRUCK',
        inbound_location: 'Yard A',
        destination: 'Business Unit 1',
        chassis_ids: ['101', '102'],
        driver_name: 'John Doe',
        driver_phone: '08012345678',
        driver_license: 'DL12345'
    },
    {
        asset_type: 'TANKER',
        inbound_location: 'Yard A',
        destination: 'Business Unit 2',
        chassis_ids: ['201', '202'],
        driver_name: 'Jane Doe',
        driver_phone: '08098765432',
        driver_license: 'DL67890'
    }
];

// --- Handle Save Assets with duplicate detection ---
const handleSaveAssets = async () => {
    if (!newAssets || newAssets.length === 0) {
        console.warn("No assets to save!");
        return;
    }

    try {
        const { data: existingAssets, error: fetchErr } = await supabase
            .from('assets')
            .select('chassis_ids');

        if (fetchErr) {
            console.error('Failed to fetch existing assets:', fetchErr);
            console.error('Failed to check duplicates');
            return;
        }

        const existingKeys = new Set();
        existingAssets.forEach(a => {
            try {
                const ids = JSON.parse(a.chassis_ids).map(Number).sort((x, y) => x - y);
                const key = ids.join('-');
                existingKeys.add(key);
            } catch (err) {
                console.warn('Failed to parse existing chassis_ids:', a, err);
            }
        });

        console.log("Existing asset keys:", existingKeys);

        let savedCount = 0;

        console.log("Single asset example:", newAssets[0]);

        for (const asset of newAssets) {
            if (!asset.chassis_ids || asset.chassis_ids.length === 0) {
                console.warn('Skipping asset with empty chassis_ids:', asset);
                continue;
            }

            const sortedIds = asset.chassis_ids.map(Number).sort((a, b) => a - b);
            const key = sortedIds.join('-');

            if (existingKeys.has(key)) {
                console.log("Duplicate skipped:", key);
                continue;
            }

            existingKeys.add(key);

            const { error: insertErr } = await supabase
                .from('assets')
                .insert({
                    asset_type: asset.asset_type,
                    location_from: asset.inbound_location,
                    location_to: asset.destination,
                    chassis_ids: JSON.stringify(sortedIds),
                    status: 'Available'
                });

            if (insertErr) {
                console.error('Failed to insert asset:', asset, insertErr);
            } else {
                console.log('Inserted asset:', key, asset);
                savedCount++;
            }
        }

        console.log(`✅ Finished: Saved ${savedCount} new assets!`);
        console.log(`Saved ${savedCount} new assets!`);

    } catch (err) {
        console.error('Unexpected error:', err);
        console.error('Error saving assets');
    }
};

// --- Execute the task ---
handleSaveAssets();
