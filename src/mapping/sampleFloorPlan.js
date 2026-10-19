// High-fidelity vector SVG blueprint based directly on B' Groceries Hyperstore Planogram & Visual Store Map
export const SAMPLE_FLOOR_PLAN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1300 850" width="1300" height="850">
  <defs>
    <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
      <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e2e8f0" stroke-width="1"/>
    </pattern>
    <filter id="shadow" x="-3%" y="-3%" width="106%" height="106%">
      <feDropShadow dx="2" dy="2" stdDeviation="3" flood-color="#000000" flood-opacity="0.08"/>
    </filter>
  </defs>

  <!-- Store Boundary & Tiled Floor -->
  <rect width="1300" height="850" fill="#f8fafc"/>
  <rect x="25" y="25" width="1250" height="800" fill="#ffffff" stroke="#94a3b8" stroke-width="3" rx="14"/>
  <rect x="25" y="25" width="1250" height="800" fill="url(#grid)" opacity="0.5"/>

  <!-- Top Stock Room Access Door -->
  <rect x="540" y="20" width="220" height="12" fill="#232F3F" rx="3"/>
  <text x="650" y="16" font-family="system-ui, sans-serif" font-size="11" font-weight="800" fill="#475569" text-anchor="middle">STOCK ROOM WAREHOUSE ACCESS (SR)</text>

  <!-- HEADER -->
  <text x="650" y="60" font-family="system-ui, sans-serif" font-size="18" font-weight="800" fill="#1e293b" text-anchor="middle">B' GROCERIES HYPERSTORE — VISUAL LAYOUT MAP</text>
  <text x="650" y="80" font-family="system-ui, sans-serif" font-size="12" font-weight="600" fill="#77BC1F" text-anchor="middle">Location Code Hierarchy: BG01 - Category - Round - Side - Block - Cell - Position</text>

  <!-- TOP PERIMETER: DISPLAY FRIDGES & COLD STORAGE (D&D / CLD / MET) -->
  <g id="top-chillers" filter="url(#shadow)">
    <!-- Coca Cola Drink Area -->
    <rect x="50" y="105" width="180" height="75" fill="#fee2e2" stroke="#ef4444" stroke-width="1.5" rx="6"/>
    <text x="140" y="135" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#b91c1c" text-anchor="middle">COCA COLA DRINK</text>
    <text x="140" y="153" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#ef4444" text-anchor="middle">Area (CLD / GRC)</text>

    <!-- Display Fridges Dairy & Fresh Drinks -->
    <rect x="250" y="105" width="340" height="75" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.5" rx="6"/>
    <text x="420" y="135" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1d4ed8" text-anchor="middle">DISPLAY FRIDGES (DAIRY &amp; FRESH DRINKS)</text>
    <text x="420" y="153" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#3b82f6" text-anchor="middle">Zone: D&amp;D (Milk, Yogurts, Butter, Chilled)</text>

    <!-- Beverages & Frozen Display -->
    <rect x="610" y="105" width="350" height="75" fill="#f0fdf4" stroke="#22c55e" stroke-width="1.5" rx="6"/>
    <text x="785" y="135" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#15803d" text-anchor="middle">BEVERAGES &amp; FROZEN DISPLAY</text>
    <text x="785" y="153" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#22c55e" text-anchor="middle">Zone: GRC / D&amp;D (PET, Can Drinks, Ice Cream)</text>

    <!-- Meat Freezer Area -->
    <rect x="980" y="105" width="270" height="75" fill="#fdf4ff" stroke="#c084fc" stroke-width="1.5" rx="6"/>
    <text x="1115" y="135" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#7e22ce" text-anchor="middle">MEAT FREEZER AREA</text>
    <text x="1115" y="153" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#a855f7" text-anchor="middle">Zone: MET / PERA (Seafood &amp; Meats)</text>
  </g>

  <!-- LEFT PERIMETER: CAFE, SEATING & GATE -->
  <g id="cafe-area">
    <rect x="50" y="210" width="160" height="380" fill="#fffbeb" stroke="#f59e0b" stroke-width="1.5" rx="6"/>
    <text x="130" y="380" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#b45309" text-anchor="middle">CAFE &amp; SEATING</text>
    <text x="130" y="405" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#d97706" text-anchor="middle">Refreshment Counter</text>
    <text x="130" y="425" font-family="system-ui, sans-serif" font-size="10" font-weight="500" fill="#78350f" text-anchor="middle">(Zone: CAF / Rest Area)</text>
  </g>

  <!-- RIGHT PERIMETER: FRESH PRODUCE DISPLAY (PERA) -->
  <g id="produce-area" filter="url(#shadow)">
    <rect x="1090" y="210" width="160" height="380" fill="#f0fdf4" stroke="#16a34a" stroke-width="2" rx="6"/>
    <text x="1170" y="380" font-family="system-ui, sans-serif" font-size="13" font-weight="700" fill="#15803d" text-anchor="middle">FRESH PRODUCE</text>
    <text x="1170" y="405" font-family="system-ui, sans-serif" font-size="11" font-weight="600" fill="#16a34a" text-anchor="middle">Fruits &amp; Vegetables</text>
    <text x="1170" y="425" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#15803d" text-anchor="middle">(Zone: PERA / Fresh)</text>
  </g>

  <!-- CENTER AISLES (A01 TO A06) & SPECIAL PROMOTION (AW1) -->
  <g id="center-aisles">
    <!-- AISLE 6 (A06): TOYS, BABIES, STATIONERY -->
    <rect x="250" y="220" width="95" height="360" fill="#f8fafc" stroke="#64748b" stroke-width="1.5" rx="4"/>
    <rect x="250" y="220" width="95" height="30" fill="#64748b" rx="4"/>
    <text x="297" y="240" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AISLE 6 (A06)</text>
    <text x="297" y="390" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#475569" text-anchor="middle" transform="rotate(-90 297 390)">TOY • BABI • STA</text>

    <!-- AISLE 5 (A05): NON-FOOD & HEALTH/BEAUTY CARE -->
    <rect x="385" y="220" width="95" height="360" fill="#fdf2f8" stroke="#ec4899" stroke-width="1.5" rx="4"/>
    <rect x="385" y="220" width="95" height="30" fill="#ec4899" rx="4"/>
    <text x="432" y="240" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AISLE 5 (A05)</text>
    <text x="432" y="390" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#be185d" text-anchor="middle" transform="rotate(-90 432 390)">NF (Non-Food) • HBC</text>

    <!-- AISLE 4 (A04): HOUSEHOLD & CLEANING -->
    <rect x="520" y="220" width="95" height="360" fill="#f0fdfa" stroke="#14b8a6" stroke-width="1.5" rx="4"/>
    <rect x="520" y="220" width="95" height="30" fill="#14b8a6" rx="4"/>
    <text x="567" y="240" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AISLE 4 (A04)</text>
    <text x="567" y="390" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#0f766e" text-anchor="middle" transform="rotate(-90 567 390)">HH (Household) • STA</text>

    <!-- AISLE 3 (A03): GROCERY PACKAGED FOODS -->
    <rect x="655" y="220" width="95" height="360" fill="#fefce8" stroke="#eab308" stroke-width="1.5" rx="4"/>
    <rect x="655" y="220" width="95" height="30" fill="#eab308" rx="4"/>
    <text x="702" y="240" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AISLE 3 (A03)</text>
    <text x="702" y="390" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#a16207" text-anchor="middle" transform="rotate(-90 702 390)">GRC (Packaged Food)</text>

    <!-- AISLE 2 (A02): GROCERY SNACKS & CONFECTIONARY -->
    <rect x="790" y="220" width="95" height="360" fill="#fff7ed" stroke="#f97316" stroke-width="1.5" rx="4"/>
    <rect x="790" y="220" width="95" height="30" fill="#f97316" rx="4"/>
    <text x="837" y="240" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AISLE 2 (A02)</text>
    <text x="837" y="390" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#c2410c" text-anchor="middle" transform="rotate(-90 837 390)">GRC (Confectionary)</text>

    <!-- AISLE 1 (A01): GROCERY BEVERAGES (PET, CANS, JUICES) -->
    <rect x="925" y="220" width="95" height="360" fill="#eff6ff" stroke="#3b82f6" stroke-width="1.5" rx="4"/>
    <rect x="925" y="220" width="95" height="30" fill="#3b82f6" rx="4"/>
    <text x="972" y="240" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">AISLE 1 (A01)</text>
    <text x="972" y="390" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="#1d4ed8" text-anchor="middle" transform="rotate(-90 972 390)">GRC (Drinks &amp; Juices)</text>

    <!-- SPECIAL PROMOTION GONDOLA (AW1) -->
    <rect x="1035" y="280" width="45" height="240" fill="#fef2f2" stroke="#dc2626" stroke-width="2" rx="4" stroke-dasharray="4,2"/>
    <text x="1057" y="400" font-family="system-ui, sans-serif" font-size="10" font-weight="800" fill="#dc2626" text-anchor="middle" transform="rotate(-90 1057 400)">PROMOTION (AW1)</text>
  </g>

  <!-- MAIN AISLE WALKWAY CORRIDORS (AW) -->
  <path d="M 220 610 L 1080 610" stroke="#cbd5e1" stroke-width="3" stroke-dasharray="8,6"/>
  <text x="650" y="605" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#94a3b8" text-anchor="middle" letter-spacing="2">MAIN AISLE WALKWAY CORRIDOR (AW)</text>

  <!-- BOTTOM CHECKOUT LANES (CHK) & CUSTOMER SERVICE -->
  <g id="checkout-area">
    <rect x="250" y="640" width="560" height="110" fill="#f8fafc" stroke="#cbd5e1" stroke-width="1.5" rx="8"/>
    <text x="270" y="665" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#334155">CHECKOUT LANES (CHK)</text>

    <!-- Cashier Registers -->
    <rect x="280" y="685" width="80" height="45" fill="#1e293b" rx="4"/>
    <text x="320" y="712" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">LANE #1</text>

    <rect x="390" y="685" width="80" height="45" fill="#1e293b" rx="4"/>
    <text x="430" y="712" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">LANE #2</text>

    <rect x="500" y="685" width="80" height="45" fill="#1e293b" rx="4"/>
    <text x="540" y="712" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">LANE #3</text>

    <rect x="610" y="685" width="80" height="45" fill="#1e293b" rx="4"/>
    <text x="650" y="712" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">LANE #4</text>

    <rect x="720" y="685" width="70" height="45" fill="#1e293b" rx="4"/>
    <text x="755" y="712" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#ffffff" text-anchor="middle">EXPRESS</text>

    <!-- Customer Service Counter -->
    <rect x="830" y="640" width="260" height="110" fill="#f1f5f9" stroke="#94a3b8" stroke-width="1.5" rx="8"/>
    <text x="960" y="675" font-family="system-ui, sans-serif" font-size="12" font-weight="700" fill="#1e293b" text-anchor="middle">CUSTOMER SERVICE COUNTER</text>
    <text x="960" y="700" font-family="system-ui, sans-serif" font-size="11" font-weight="500" fill="#64748b" text-anchor="middle">Returns • Membership • Inquiries</text>
  </g>

  <!-- DOORS & GATES -->
  <!-- Staff / Cafe Gate (bottom-left) -->
  <rect x="50" y="815" width="140" height="12" fill="#f59e0b" rx="3"/>
  <text x="120" y="842" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#d97706" text-anchor="middle">STAFF / CAFE GATE</text>

  <!-- Supplier Entrance (center-bottom) -->
  <rect x="540" y="815" width="160" height="12" fill="#3b82f6" rx="3"/>
  <text x="620" y="842" font-family="system-ui, sans-serif" font-size="11" font-weight="700" fill="#2563eb" text-anchor="middle">SUPPLIER ENTRANCE</text>

  <!-- Main Store Entrance (bottom-right) -->
  <rect x="980" y="815" width="180" height="12" fill="#77BC1F" rx="3"/>
  <text x="1070" y="842" font-family="system-ui, sans-serif" font-size="12" font-weight="800" fill="#77BC1F" text-anchor="middle">B' GROCERIES MAIN ENTRANCE</text>

  <!-- Orientation Badge -->
  <g transform="translate(1225, 60)">
    <circle cx="0" cy="0" r="18" fill="#ffffff" stroke="#cbd5e1" stroke-width="1.5"/>
    <polygon points="0,-14 4,-2 -4,-2" fill="#dc2626"/>
    <polygon points="0,14 4,2 -4,2" fill="#64748b"/>
    <text x="0" y="-5" font-family="system-ui, sans-serif" font-size="8" font-weight="800" fill="#dc2626" text-anchor="middle">N</text>
  </g>
</svg>`;
