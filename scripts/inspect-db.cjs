const { Client } = require('pg');
const client = new Client({ connectionString: 'postgresql://root:admin%40123@localhost:5432/store_mapping_db' });

async function run() {
  await client.connect();
  const resCols = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'zones'");
  console.log('zones columns:', resCols.rows.map(r => `${r.column_name} (${r.data_type})`));
  const resData = await client.query('SELECT * FROM zones');
  console.log('zones rows count:', resData.rows.length);
  console.log('zones sample rows:', resData.rows.slice(0, 5));
  
  const locCols = await client.query("SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'location_codes'");
  console.log('location_codes columns:', locCols.rows.map(r => `${r.column_name}`));
  
  const locCount = await client.query('SELECT count(*) FROM location_codes');
  console.log('location_codes count:', locCount.rows[0].count);

  const locSample = await client.query('SELECT id, code, full_code, zone, aisle, shelf, barcode FROM location_codes LIMIT 5');
  console.log('location_codes sample:', locSample.rows);

  await client.end();
}

run().catch(console.error);
