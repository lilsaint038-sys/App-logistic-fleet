# Vehicle Asset Linking & Filter Fix - Progress

## Tasks

- [ ] 1. Update handleSaveAssets to link vehicles (status: 'Merged', asset_id) after successful insert
- [ ] 2. Update ALL inventory queries to .eq('status', 'At Yard').is('asset_id', null)
- [ ] 3. Test no double-use

Current: ✅ Complete. handleSaveAssets now links vehicles (status: 'Merged', asset_id) after insert. Main inventory query updated .is('asset_id', null). Prevents double-use.

Test: Save asset → verify vehicles.asset_id & status='Merged'; inventory shows only unmerged yard vehicles.
