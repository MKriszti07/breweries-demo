require('dotenv').config();

const express = require('express');
const { CosmosClient } = require('@azure/cosmos');

const app = express();
app.use(express.json());

const COSMOS_ENDPOINT = process.env.COSMOS_ENDPOINT;
const COSMOS_KEY = process.env.COSMOS_KEY;
const COSMOS_DATABASE = process.env.COSMOS_DATABASE || 'BreweriesDB';
const COSMOS_CONTAINER = process.env.COSMOS_CONTAINER || 'breweries';

if (!COSMOS_ENDPOINT || !COSMOS_KEY) {
  console.warn('COSMOS_ENDPOINT or COSMOS_KEY not set. App may not connect to Cosmos DB in this environment.');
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

// GET / => simple status
app.get('/', (req, res) => {
  res.send({ status: 'OK', message: 'Breweries demo app' });
});

// GET /breweries => list stored breweries from Cosmos DB (limit 100)
app.get('/breweries', async (req, res) => {
  try {
    const container = await getContainer();
    const querySpec = {
      query: 'SELECT TOP 100 * FROM c'
    };
    const { resources: items } = await container.items.query(querySpec).fetchAll();
    res.json(items);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: 'Error querying Cosmos DB', details: err.message });
  }
});

// POST /breweries => insert one brewery document (expects JSON body)
app.post('/breweries', async (req, res) => {
  const data = req.body;
  if (!data || !data.id) {
    return res.status(400).send({ error: 'Document must have an id field' });
  }
  try {
    const container = await getContainer();
    const { resource } = await container.items.create(data);
    res.status(201).json(resource);
  } catch (err) {
    console.error(err);
    res.status(500).send({ error: 'Error creating item', details: err.message });
  }
});

// GET /health to check connectivity
app.get('/health', async (req, res) => {
  try {
    // Attempt a simple read operation
    const container = await getContainer();
    await container.items.query({ query: 'SELECT TOP 1 * FROM c' }).fetchAll();
    res.json({ status: 'ok', cosmos: true });
  } catch (err) {
    res.json({ status: 'ok', cosmos: false, details: err.message });
  }
});

const port = process.env.PORT || 8080;
app.listen(port, () => {
  console.log(`Listening on ${port}`);
});