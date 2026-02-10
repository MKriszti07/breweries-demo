require('dotenv').config();

// seed script: fetches breweries from the Open Brewery DB and inserts into Cosmos DB
const { CosmosClient } = require('@azure/cosmos');

const COSMOS_ENDPOINT = process.env.COSMOS_ENDPOINT;
const COSMOS_KEY = process.env.COSMOS_KEY;
const COSMOS_DATABASE = process.env.COSMOS_DATABASE || 'BreweriesDB';
const COSMOS_CONTAINER = process.env.COSMOS_CONTAINER || 'breweries';

if (!COSMOS_ENDPOINT || !COSMOS_KEY) {
  console.error('Set COSMOS_ENDPOINT and COSMOS_KEY as environment variables before running seed script.');
  process.exit(1);
}

const client = new CosmosClient({ endpoint: COSMOS_ENDPOINT, key: COSMOS_KEY });

async function getContainer() {
  const { database } = await client.databases.createIfNotExists({ id: COSMOS_DATABASE });
  const { container } = await database.containers.createIfNotExists({
    id: COSMOS_CONTAINER,
    partitionKey: { kind: 'Hash', paths: ['/id'] }
  });
  return container;
}

async function fetchBreweries(page = 1, per_page = 50) {
  const url = `https://api.openbrewerydb.org/v1/breweries?page=${page}&per_page=${per_page}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch breweries: ${res.status}`);
  return res.json();
}

async function seedAllPages(pages = 4) {
  try {
    const container = await getContainer();
    for (let p = 1; p <= pages; p++) {
      console.log(`Fetching page ${p}`);
      const breweries = await fetchBreweries(p);
      for (const b of breweries) {
        // Ensure id field exists and is a string (Open Brewery DB uses 'id' already)
        b.id = String(b.id);
        try {
          await container.items.create(b);
        } catch (err) {
          // ignore duplicates or conflicts
          console.error('Item insert error:', err.message);
        }
      }
      console.log(`Seeded page ${p} (${breweries.length} items)`);
    }
    console.log('Seeding completed.');
  } catch (err) {
    console.error('Seeding failed:', err);
  }
}

seedAllPages(4);