// Enhanced Location Code Form Field - Add Stock Room Linking
// Insert this code in LocationCodes.jsx after the Barcode field (around line 900)

/* Stock Room Location Link - Only show for STORE area */
{form.area === 'STORE' && (
  <div className="col-span-full">
    <Field label={
      <>
        <span className="flex items-center gap-2">
          <span>📦</span>
          <span>{isKh ? 'ភ្ជាប់ទីតាំងឃ្លាំងស្តុក' : 'Linked Stock Room Location'}</span>
          <span className="ml-auto text-xs font-normal opacity-60">{isKh ? 'ស្រេច' : 'Optional'}</span>
        </span>
      </>
    }>
      <SelectInput
        value={form.stockRoomLocation || form.linkedStockRoom || ''}
        onChange={(e) => setForm((prev) => ({
          ...prev,
          stockRoomLocation: e.target.value,
          linkedStockRoom: e.target.value
        }))}
      >
        <option value="">{isKh ? '-- គ្មានភ្ជាប់ --' : '-- No Stock Room Link --'}</option>
        <optgroup label={isKh ? '📦 ទីតាំងឃ្លាំងស្តុក' : '📦 Stock Room Locations'}>
          {items
            .filter(loc => {
              const isStockRoom = loc.area === 'STOCK_ROOM' || loc.area === 'WAREHOUSE'
              // Show matching category or all stock room locations
              if (form.categoryDesc) {
                const matchesCategory = (loc.categoryDesc || loc.categoryEn || '').toLowerCase()
                  .includes((form.categoryDesc || '').toLowerCase())
                return isStockRoom && (matchesCategory || true) // Show all but prioritize matches
              }
              return isStockRoom
            })
            .sort((a, b) => {
              // Prioritize matching categories
              if (form.categoryDesc) {
                const aMatch = (a.categoryDesc || '').toLowerCase().includes((form.categoryDesc || '').toLowerCase())
                const bMatch = (b.categoryDesc || '').toLowerCase().includes((form.categoryDesc || '').toLowerCase())
                if (aMatch && !bMatch) return -1
                if (!aMatch && bMatch) return 1
              }
              return (a.code || '').localeCompare(b.code || '')
            })
            .map(loc => {
              const matches = form.categoryDesc &&
                (loc.categoryDesc || loc.categoryEn || '').toLowerCase()
                  .includes((form.categoryDesc || '').toLowerCase())
              return (
                <option
                  key={loc.id || loc.code}
                  value={loc.code}
                  style={matches ? { fontWeight: 'bold', backgroundColor: 'rgba(var(--primary-rgb), 0.1)' } : {}}
                >
                  {loc.code} • {loc.zone}-{loc.aisle || loc.round}
                  {loc.categoryDesc && ` • ${loc.categoryDesc}`}
                  {matches ? ' ✓' : ''}
                </option>
              )
            })}
        </optgroup>
      </SelectInput>
      <div className="flex items-start gap-2 mt-2 p-3 rounded-lg" style={{ backgroundColor: 'rgba(var(--accent-rgb), 0.08)', border: '1px solid rgba(var(--accent-rgb), 0.2)' }}>
        <span style={{ color: 'var(--accent)', fontSize: '18px' }}>💡</span>
        <p className="text-xs leading-relaxed" style={{ color: isDark ? 'var(--accent)' : '#e65100' }}>
          {isKh
            ? 'ភ្ជាប់ទីតាំងឃ្លាំងស្តុកដែលផ្ទុកផលិតផលដូចគ្នាសម្រាប់ការបំពេញស្តុករហ័ស។ បុគ្គលិកអាចស្កែនលេខកូដនៅទីតាំងហាងហើយរកឃើញភ្លាមៗនូវកន្លែងស្តុកផលិតផលនោះ។'
            : 'Link the stock room location that holds the same product for quick refilling. Staff can scan the store location code and instantly find where to get refill stock.'
          }
        </p>
      </div>
      {(form.stockRoomLocation || form.linkedStockRoom) && (
        <div className="mt-3 p-3 rounded-lg border" style={{
          backgroundColor: 'rgba(var(--primary-rgb), 0.08)',
          borderColor: 'rgba(var(--primary-rgb), 0.3)'
        }}>
          <div className="flex items-center gap-2 mb-2">
            <span style={{ color: 'var(--primary)', fontSize: '18px' }}>✓</span>
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--primary)' }}>
              {isKh ? 'បានភ្ជាប់' : 'Linked Successfully'}
            </span>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <span className="font-mono font-bold" style={{ color: 'var(--primary)' }}>
              🏪 {form.code || buildStandardLocationCode(form)}
            </span>
            <span style={{ color: '#666' }}>→</span>
            <span className="font-mono font-bold" style={{ color: 'var(--accent)' }}>
              📦 {form.stockRoomLocation || form.linkedStockRoom}
            </span>
          </div>
        </div>
      )}
    </Field>
  </div>
)}

// Note: This code should be inserted in the LocationCodes.jsx file within the form section
// After the barcode field and before the Area selection field
