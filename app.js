        // Helper function for Firebase Analytics tracking
        function trackEvent(eventName, eventParams = {}) {
            if (window.firebaseAnalytics) {
                try {
                    window.firebaseAnalytics.logEvent(eventName, eventParams);
                } catch (error) {
                    console.log('Analytics tracking error:', error);
                }
            }
        }
        
        // Set your Mapbox access token
        mapboxgl.accessToken = 'pk.eyJ1Ijoicmpha2llbCIsImEiOiJjbWhxczZ6dXgwenExMmlweGloOTl4ZTNpIn0.QbIqabo219TmdaQmtGps1A';

        // Initialize the map
        const map = new mapboxgl.Map({
            container: 'map',
            style: 'mapbox://styles/mapbox/streets-v12',
            center: [-85, 35], // Center on the southeastern US
            zoom: 5
        });
        
        // Add error handling for map
        map.on('error', (e) => {
            console.error('Map error:', e);
        });
        
        map.on('style.load', () => {
            console.log('Map style loaded');
        });
        
        // Add state boundary layers when map loads
        map.on('load', () => {
            console.log('Map loaded, adding state boundaries...');
            // Add state boundaries source (using US states GeoJSON)
            map.addSource('states', {
                type: 'geojson',
                data: 'https://raw.githubusercontent.com/PublicaMundi/MappingAPI/master/data/geojson/us-states.json'
            });
            
            // Wait for the source to load (use 'once' so it only fires once)
            map.once('data', (e) => {
                if (e.sourceId === 'states' && e.isSourceLoaded) {
                    console.log('States source loaded');
                    // Update state boundaries after source loads
                    updateStateBoundaries();
                }
            });
            
            // Add state boundaries layer (unselected - gray, more visible)
            map.addLayer({
                id: 'state-boundaries',
                type: 'line',
                source: 'states',
                paint: {
                    'line-color': '#666',
                    'line-width': 2,
                    'line-opacity': 0.9
                },
                filter: ['in', 'name', '']
            });
            
            // Add state fill layer (shows all states, with different colors for selected vs unselected)
            // Note: This layer is added AFTER the map loads, so it won't cover the base map
            map.addLayer({
                id: 'state-fill',
                type: 'fill',
                source: 'states',
                paint: {
                    'fill-color': [
                        'case',
                        ['in', ['get', 'name'], ['literal', []]], // Will be updated dynamically
                        '#4CAF50', // Green for selected
                        '#E0E0E0'  // Light gray for unselected
                    ],
                    'fill-opacity': [
                        'case',
                        ['in', ['get', 'name'], ['literal', []]], // Will be updated dynamically
                        0.15, // Selected
                        0.05  // Unselected (very light)
                    ]
                }
            }, 'waterway-label'); // Insert before labels so states don't cover labels
            
            // Add hover layer for interactive highlighting (placed after fill layer so it's on top)
            map.addLayer({
                id: 'state-hover',
                type: 'fill',
                source: 'states',
                paint: {
                    'fill-color': [
                        'case',
                        ['in', ['get', 'name'], ['literal', []]], // Check if selected
                        '#FF9800', // Orange for selected states on hover
                        '#2196F3'  // Blue for unselected states on hover
                    ],
                    'fill-opacity': 0.4
                },
                filter: ['==', 'name', '']
            });
            
            // Helper function to get selected state names
            function getSelectedStateNames() {
                const stateNameMap = {};
                allStates.forEach(state => {
                    stateNameMap[state.abbr] = state.name;
                });
                return Array.from(selectedStates).map(abbr => stateNameMap[abbr]).filter(Boolean);
            }
            
            // Helper function to handle state hover
            function handleStateHover(stateName) {
                if (stateName !== hoveredStateName) {
                    hoveredStateName = stateName;
                    const selectedNames = getSelectedStateNames();
                    map.setFilter('state-hover', ['==', 'name', stateName]);
                    // Update hover color based on selection
                    map.setPaintProperty('state-hover', 'fill-color', [
                        'case',
                        ['in', ['get', 'name'], ['literal', selectedNames]],
                        '#FF9800', // Orange for selected
                        '#2196F3'  // Blue for unselected
                    ]);
                    map.getCanvas().style.cursor = 'pointer';
                }
            }
            
            // Helper function to handle state click
            function handleStateClick(stateName) {
                const stateObj = allStates.find(s => s.name === stateName);
                if (stateObj) {
                    const stateAbbr = stateObj.abbr;
                    // Toggle selection
                    if (selectedStates.has(stateAbbr)) {
                        selectedStates.delete(stateAbbr);
                    } else {
                        selectedStates.add(stateAbbr);
                    }
                    // Update checkboxes
                    initializeStateCheckboxes();
                    // Update map display
                    updateMapDisplay();
                }
            }
            
            // When the mouse moves over the state-fill layer, update the hover state
            map.on('mousemove', 'state-fill', (e) => {
                if (e.features.length > 0) {
                    handleStateHover(e.features[0].properties.name);
                }
            });
            
            // When the mouse leaves the state-fill layer, remove the hover state
            map.on('mouseleave', 'state-fill', () => {
                hoveredStateName = null;
                map.setFilter('state-hover', ['==', 'name', '']);
                map.getCanvas().style.cursor = '';
            });
            
            // When clicking on a state, toggle its selection
            map.on('click', 'state-fill', (e) => {
                // Check if click is on a marker, popup, or other interactive element
                const target = e.originalEvent.target;
                if (target && (
                    target.closest('.mapboxgl-marker') || 
                    target.closest('.marker-cluster') ||
                    target.closest('.mapboxgl-popup') ||
                    target.closest('.mapboxgl-popup-content')
                )) {
                    return; // Don't handle state click if clicking on a marker or popup
                }
                
                if (e.features.length > 0) {
                    handleStateClick(e.features[0].properties.name);
                }
            });
            
            // Also handle hover and click on state-boundaries layer
            map.on('mousemove', 'state-boundaries', (e) => {
                if (e.features.length > 0) {
                    handleStateHover(e.features[0].properties.name);
                }
            });
            
            map.on('mouseleave', 'state-boundaries', () => {
                hoveredStateName = null;
                map.setFilter('state-hover', ['==', 'name', '']);
                map.getCanvas().style.cursor = '';
            });
            
            map.on('click', 'state-boundaries', (e) => {
                // Check if click is on a marker, popup, or other interactive element
                const target = e.originalEvent.target;
                if (target && (
                    target.closest('.mapboxgl-marker') || 
                    target.closest('.marker-cluster') ||
                    target.closest('.mapboxgl-popup') ||
                    target.closest('.mapboxgl-popup-content')
                )) {
                    return; // Don't handle state click if clicking on a marker or popup
                }
                
                if (e.features.length > 0) {
                    handleStateClick(e.features[0].properties.name);
                }
            });
        });

        // CSV data will be loaded here
        let csvData = [];
        let currentMarkers = [];
        let useHPSADataset = true; // Always use HPSA Dashboard
        let hpsaScoreMin = 21;
        let hpsaScoreMax = 25;
        let preloadedData = null;
        let preloadedMarkers = {}; // Store markers by state
        let selectedStates = new Set(); // Will be initialized with all states after allStates is defined
        let geocodingCache = new Map(); // Cache for geocoding results
        let newGeocodingResults = []; // Store new geocoding results to save
        let filterChristianOnly = false; // Toggle for Christian faith-based clinics
        let filterOutCorrectional = false; // Toggle to filter out correctional facilities
        let filterOutIndianReservations = false; // Toggle to filter out Indian reservations
        let hoveredStateName = null; // Track currently hovered state
        
        // All available states (all 50 states)
        const allStates = [
            { abbr: 'AL', name: 'Alabama' },
            { abbr: 'AK', name: 'Alaska' },
            { abbr: 'AZ', name: 'Arizona' },
            { abbr: 'AR', name: 'Arkansas' },
            { abbr: 'CA', name: 'California' },
            { abbr: 'CO', name: 'Colorado' },
            { abbr: 'CT', name: 'Connecticut' },
            { abbr: 'DE', name: 'Delaware' },
            { abbr: 'FL', name: 'Florida' },
            { abbr: 'GA', name: 'Georgia' },
            { abbr: 'HI', name: 'Hawaii' },
            { abbr: 'ID', name: 'Idaho' },
            { abbr: 'IL', name: 'Illinois' },
            { abbr: 'IN', name: 'Indiana' },
            { abbr: 'IA', name: 'Iowa' },
            { abbr: 'KS', name: 'Kansas' },
            { abbr: 'KY', name: 'Kentucky' },
            { abbr: 'LA', name: 'Louisiana' },
            { abbr: 'ME', name: 'Maine' },
            { abbr: 'MD', name: 'Maryland' },
            { abbr: 'MA', name: 'Massachusetts' },
            { abbr: 'MI', name: 'Michigan' },
            { abbr: 'MN', name: 'Minnesota' },
            { abbr: 'MS', name: 'Mississippi' },
            { abbr: 'MO', name: 'Missouri' },
            { abbr: 'MT', name: 'Montana' },
            { abbr: 'NE', name: 'Nebraska' },
            { abbr: 'NV', name: 'Nevada' },
            { abbr: 'NH', name: 'New Hampshire' },
            { abbr: 'NJ', name: 'New Jersey' },
            { abbr: 'NM', name: 'New Mexico' },
            { abbr: 'NY', name: 'New York' },
            { abbr: 'NC', name: 'North Carolina' },
            { abbr: 'ND', name: 'North Dakota' },
            { abbr: 'OH', name: 'Ohio' },
            { abbr: 'OK', name: 'Oklahoma' },
            { abbr: 'OR', name: 'Oregon' },
            { abbr: 'PA', name: 'Pennsylvania' },
            { abbr: 'RI', name: 'Rhode Island' },
            { abbr: 'SC', name: 'South Carolina' },
            { abbr: 'SD', name: 'South Dakota' },
            { abbr: 'TN', name: 'Tennessee' },
            { abbr: 'TX', name: 'Texas' },
            { abbr: 'UT', name: 'Utah' },
            { abbr: 'VT', name: 'Vermont' },
            { abbr: 'VA', name: 'Virginia' },
            { abbr: 'WA', name: 'Washington' },
            { abbr: 'WV', name: 'West Virginia' },
            { abbr: 'WI', name: 'Wisconsin' },
            { abbr: 'WY', name: 'Wyoming' }
        ];
        
        // Initialize selectedStates with all states by default
        selectedStates = new Set(allStates.map(s => s.abbr));
        
        // State name to abbreviation mapping
        const stateNameToAbbr = {
            'Alabama': 'AL', 'Alaska': 'AK', 'Arizona': 'AZ', 'Arkansas': 'AR', 'California': 'CA',
            'Colorado': 'CO', 'Connecticut': 'CT', 'Delaware': 'DE', 'Florida': 'FL', 'Georgia': 'GA',
            'Hawaii': 'HI', 'Idaho': 'ID', 'Illinois': 'IL', 'Indiana': 'IN', 'Iowa': 'IA',
            'Kansas': 'KS', 'Kentucky': 'KY', 'Louisiana': 'LA', 'Maine': 'ME', 'Maryland': 'MD',
            'Massachusetts': 'MA', 'Michigan': 'MI', 'Minnesota': 'MN', 'Mississippi': 'MS', 'Missouri': 'MO',
            'Montana': 'MT', 'Nebraska': 'NE', 'Nevada': 'NV', 'New Hampshire': 'NH', 'New Jersey': 'NJ',
            'New Mexico': 'NM', 'New York': 'NY', 'North Carolina': 'NC', 'North Dakota': 'ND', 'Ohio': 'OH',
            'Oklahoma': 'OK', 'Oregon': 'OR', 'Pennsylvania': 'PA', 'Rhode Island': 'RI', 'South Carolina': 'SC',
            'South Dakota': 'SD', 'Tennessee': 'TN', 'Texas': 'TX', 'Utah': 'UT', 'Vermont': 'VT',
            'Virginia': 'VA', 'Washington': 'WA', 'West Virginia': 'WV', 'Wisconsin': 'WI', 'Wyoming': 'WY'
        };
        
        // Function to create a cache key from address fields
        function createCacheKey(row) {
            const address = (row['HPSA Facility Address'] || '').trim();
            const cityState = (row['HPSA Facility City and State'] || '').trim();
            const zipCode = (row['HPSA Facility ZIP Code'] || '').trim();
            const countyState = (row['Proper County Name and State Abbreviation'] || '').trim();
            
            // Create a unique key based on available fields
            if (address && cityState) {
                return `${address}|${cityState}`.toLowerCase();
            } else if (cityState) {
                return `city|${cityState}`.toLowerCase();
            } else if (zipCode) {
                return `zip|${zipCode}`.toLowerCase();
            } else if (countyState) {
                return `county|${countyState}`.toLowerCase();
            }
            return null;
        }
        
        // Function to parse CSV line (simple version for cache)
        function parseCSVLine(line) {
            const values = [];
            let currentValue = '';
            let inQuotes = false;
            
            for (let i = 0; i < line.length; i++) {
                const char = line[i];
                
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    values.push(currentValue.trim());
                    currentValue = '';
                } else {
                    currentValue += char;
                }
            }
            values.push(currentValue.trim());
            return values;
        }
        
        // Function to load geocoding cache from CSV
        async function loadGeocodingCache() {
            try {
                const response = await fetch('HPSA_DASHBOARD_GEOCODING.csv');
                if (!response.ok) {
                    console.log('No geocoding cache found, starting fresh');
                    return;
                }
                
                const csvText = await response.text();
                const lines = csvText.split('\n');
                
                // Skip header
                for (let i = 1; i < lines.length; i++) {
                    if (lines[i].trim() === '') continue;
                    
                    const values = parseCSVLine(lines[i]);
                    if (values.length >= 3) {
                        const key = values[0].trim();
                        const lng = parseFloat(values[1].trim());
                        const lat = parseFloat(values[2].trim());
                        
                        if (key && !isNaN(lng) && !isNaN(lat)) {
                            geocodingCache.set(key, [lng, lat]);
                        }
                    }
                }
                
                console.log(`Loaded ${geocodingCache.size} geocoding results from cache`);
            } catch (error) {
                console.log('Could not load geocoding cache:', error);
            }
        }
        
        // Function to escape CSV field
        function escapeCSVField(field) {
            if (field.includes(',') || field.includes('"') || field.includes('\n')) {
                return `"${field.replace(/"/g, '""')}"`;
            }
            return field;
        }
        
        // Function to save geocoding cache to CSV on server
        async function saveGeocodingCache() {
            if (newGeocodingResults.length === 0) {
                console.log('No new geocoding results to save');
                return;
            }
            
            // Create CSV content
            let csvContent = 'Cache Key,Longitude,Latitude\n';
            
            // Add all cache entries (sorted by key for consistency)
            const sortedEntries = Array.from(geocodingCache.entries()).sort((a, b) => a[0].localeCompare(b[0]));
            sortedEntries.forEach(([key, coords]) => {
                csvContent += `${escapeCSVField(key)},${coords[0]},${coords[1]}\n`;
            });
            
            // Send to server via POST request
            try {
                const response = await fetch('/save-geocoding-cache', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ csv_content: csvContent })
                });
                
                if (response.ok) {
                    const result = await response.json();
                    console.log(`Saved ${geocodingCache.size} geocoding results to cache on server (${newGeocodingResults.length} new)`);
                    newGeocodingResults = [];
                } else {
                    const error = await response.json();
                    console.error('Error saving geocoding cache:', error);
                }
            } catch (error) {
                console.error('Error saving geocoding cache to server:', error);
                // Fallback: trigger download if server save fails
                const blob = new Blob([csvContent], { type: 'text/csv' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'HPSA_DASHBOARD_GEOCODING.csv';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
                console.log('Fell back to downloading cache file');
            }
        }
        
        // Geocoding function using Mapbox Geocoding API with cache and county fallback
        async function geocodeLocation(row) {
            const cacheKey = createCacheKey(row);
            
            // Check cache first
            if (cacheKey && geocodingCache.has(cacheKey)) {
                return geocodingCache.get(cacheKey);
            }
            
            const address = row['HPSA Facility Address'] || '';
            const cityState = row['HPSA Facility City and State'] || '';
            const zipCode = row['HPSA Facility ZIP Code'] || '';
            const countyState = row['Proper County Name and State Abbreviation'] || '';
            
            // Try geocoding in order: address -> city/state -> zip -> county/state
            let query = '';
            if (address && address.trim() !== '' && cityState && cityState.trim() !== '') {
                query = `${address}, ${cityState}`.trim();
            } else if (cityState && cityState.trim() !== '') {
                query = cityState.trim();
            } else if (zipCode && zipCode.trim() !== '') {
                query = zipCode.trim();
            } else if (countyState && countyState.trim() !== '') {
                query = countyState.trim();
            }
            
            // Try geocoding if we have a query
            if (query) {
                try {
                    const response = await fetch(
                        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${mapboxgl.accessToken}&limit=1`
                    );
                    const data = await response.json();
                    
                    if (data.features && data.features.length > 0) {
                        const [lng, lat] = data.features[0].center;
                        const coords = [lng, lat];
                        
                        // Store in cache
                        if (cacheKey) {
                            geocodingCache.set(cacheKey, coords);
                            newGeocodingResults.push({ key: cacheKey, coords: coords });
                        }
                        
                        return coords;
                    }
                } catch (error) {
                    console.error('Geocoding error:', error);
                }
            }
            
            // Fallback to county coordinates if geocoding fails
            if (countyState) {
                // Extract county and state from "County Name, ST" format
                // Handle cases like "St. Lawrence County, NY" or "Bell County, KY"
                const parts = countyState.split(',').map(p => p.trim());
                if (parts.length >= 2) {
                    let county = parts[0];
                    let state = parts[1];
                    
                    // Remove "County" suffix if present (will be added by normalizeCountyName)
                    county = county.replace(/\s+County\s*$/i, '').trim();
                    
                    // Convert state name to abbreviation if needed
                    if (stateNameToAbbr[state]) {
                        state = stateNameToAbbr[state];
                    }
                    
                    const countyCoords = getCountyCoordinates(county, state);
                    if (countyCoords) {
                        console.log(`Using county fallback for ${countyState}`);
                        return countyCoords;
                    }
                }
            }
            
            // Try to get county from County and State fields if available
            let state = row.State || '';
            if (state) {
                // Convert state name to abbreviation if needed
                if (stateNameToAbbr[state]) {
                    state = stateNameToAbbr[state];
                }
                
                // Try to find county in the County field
                const county = row.County || '';
                if (county) {
                    const countyCoords = getCountyCoordinates(county, state);
                    if (countyCoords) {
                        console.log(`Using county fallback for ${county}, ${state}`);
                        return countyCoords;
                    }
                }
            }
            
            return null;
        }

        // Function to parse CSV data
        function parseCSV(csvText) {
            const lines = csvText.split('\n');
            if (lines.length === 0) {
                console.error('CSV is empty');
                return [];
            }
            
            // Parse header line (handling quoted fields)
            const headerValues = [];
            let currentHeader = '';
            let inQuotes = false;
            for (let j = 0; j < lines[0].length; j++) {
                const char = lines[0][j];
                if (char === '"') {
                    inQuotes = !inQuotes;
                } else if (char === ',' && !inQuotes) {
                    headerValues.push(currentHeader.trim());
                    currentHeader = '';
                } else {
                    currentHeader += char;
                }
            }
            headerValues.push(currentHeader.trim());
            const headers = headerValues.map(h => h.trim());
            
            console.log(`Parsing CSV with ${headers.length} columns:`, headers.slice(0, 5).join(', '), '...');
            
            const data = [];

            for (let i = 1; i < lines.length; i++) {
                if (lines[i].trim() === '') continue;
                
                const values = [];
                let currentValue = '';
                inQuotes = false;
                
                for (let j = 0; j < lines[i].length; j++) {
                    const char = lines[i][j];
                    
                    if (char === '"') {
                        inQuotes = !inQuotes;
                    } else if (char === ',' && !inQuotes) {
                        values.push(currentValue.trim());
                        currentValue = '';
                    } else {
                        currentValue += char;
                    }
                }
                values.push(currentValue.trim());
                
                if (values.length > 0) {
                    const row = {};
                    headers.forEach((header, index) => {
                        row[header] = values[index] || '';
                    });
                    data.push(row);
                }
            }
            
            console.log(`Parsed ${data.length} records from CSV`);
            if (data.length > 0) {
                console.log('First record sample:', Object.keys(data[0]).slice(0, 5));
            }
            
            return data;
        }

        // Function to normalize county name for lookup
        function normalizeCountyName(county) {
            if (!county) return '';
            // Remove "County" suffix if present, then add it back for consistency
            let normalized = county.trim();
            if (normalized.toLowerCase().endsWith(' county')) {
                normalized = normalized.substring(0, normalized.length - 7).trim();
            }
            // Capitalize first letter of each word
            normalized = normalized.split(' ').map(word => {
                if (word.length === 0) return word;
                return word[0].toUpperCase() + word.slice(1).toLowerCase();
            }).join(' ');
            // Add "County" suffix if not present
            if (!normalized.toLowerCase().endsWith(' county')) {
                normalized = normalized + ' County';
            }
            return normalized;
        }
        
        // Function to get county coordinates (simplified - using approximate center points)
        function getCountyCoordinates(county, state) {
            if (!county || !state) return null;
            
            // Normalize county name
            const normalizedCounty = normalizeCountyName(county);
            
            // This is a simplified mapping - in a real app you'd use a proper geocoding service
            const countyCoords = {
                // Virginia counties
                'Alexandria City, VA': [-77.0469, 38.8048],
                'Arlington County, VA': [-77.1003, 38.8816],
                'Fairfax County, VA': [-77.3003, 38.8462],
                'Loudoun County, VA': [-77.6375, 39.0887],
                'Prince William County, VA': [-77.4663, 38.7034],
                'Henrico County, VA': [-77.4064, 37.5385],
                'Chesterfield County, VA': [-77.5047, 37.3768],
                'Norfolk City, VA': [-76.2859, 36.8468],
                'Virginia Beach City, VA': [-76.0092, 36.8529],
                'Richmond City, VA': [-77.4360, 37.5407],
                'Portsmouth City, VA': [-76.2983, 36.8354],
                'Danville City, VA': [-79.3950, 36.5860],
                'Martinsville City, VA': [-79.8725, 36.6865],
                'Scott County, VA': [-82.6031, 36.7143],
                'Wise County, VA': [-82.6207, 36.9759],
                'Lee County, VA': [-83.1301, 36.7054],
                'Pittsylvania County, VA': [-79.3970, 36.8215],
                'Halifax County, VA': [-78.9286, 36.7668],
                
                // Tennessee counties
                'Campbell County, TN': [-84.1497, 36.4015],
                'Knox County, TN': [-83.9257, 35.9606],
                'Davidson County, TN': [-86.7816, 36.1627],
                'Shelby County, TN': [-89.8955, 35.2017],
                'Hamilton County, TN': [-85.2485, 35.1801],
                'Rutherford County, TN': [-86.3906, 35.8423],
                'Williamson County, TN': [-86.8989, 35.8945],
                'Sullivan County, TN': [-82.3047, 36.4372],
                'Washington County, TN': [-82.4931, 36.2934],
                'Blount County, TN': [-83.9584, 35.6870],
                'Lawrence County, TN': [-87.3953, 35.2170],
                'McNairy County, TN': [-88.5603, 35.1759],
                'Claiborne County, TN': [-83.6587, 36.4851],
                'Scott County, TN': [-84.5080, 36.4284],
                'Sumner County, TN': [-86.4586, 36.4692],
                'Hardin County, TN': [-88.1881, 35.1998],
                'Stewart County, TN': [-87.8381, 36.5015],
                'Montgomery County, TN': [-87.4950, 36.4967],
                'Madison County, TN': [-88.8453, 35.6081],
                'Fayette County, TN': [-89.4065, 35.1970],
                'Wayne County, TN': [-87.7870, 35.2397],
                'Macon County, TN': [-86.0078, 36.5319],
                
                // Alabama counties
                'Jefferson County, AL': [-86.7795, 33.5207],
                'Mobile County, AL': [-88.1030, 30.6944],
                'Madison County, AL': [-86.5689, 34.7304],
                'Montgomery County, AL': [-86.2999, 32.3617],
                'Shelby County, AL': [-86.6509, 33.2644],
                'Tuscaloosa County, AL': [-87.5692, 33.2098],
                'Baldwin County, AL': [-87.7461, 30.7277],
                'Lee County, AL': [-85.4045, 32.6010],
                'Morgan County, AL': [-86.9909, 34.4534],
                'Calhoun County, AL': [-85.8358, 33.7718],
                'Lawrence County, AL': [-87.3347, 34.5214],
                'Sumter County, AL': [-88.1975, 32.5914],
                'Marengo County, AL': [-87.7461, 32.2476],
                'Hale County, AL': [-87.6258, 32.7606],
                'Lauderdale County, AL': [-87.6431, 34.8998],
                'Walker County, AL': [-87.3003, 33.8031],
                'Wilcox County, AL': [-87.3111, 31.9892],
                'Monroe County, AL': [-87.3242, 31.5709],
                'Pickens County, AL': [-88.0814, 33.2806],
                'Greene County, AL': [-87.9625, 32.8536],
                'Franklin County, AL': [-87.8431, 34.4417],
                'Clarke County, AL': [-87.7461, 31.6767],
                'Bullock County, AL': [-85.7158, 32.1006],
                'Colbert County, AL': [-87.8053, 34.7008],
                'Dallas County, AL': [-87.1064, 32.3258],
                'Perry County, AL': [-87.2875, 32.6386],
                'Lamar County, AL': [-88.0964, 33.7792],
                
                // Pennsylvania counties
                'Philadelphia County, PA': [-75.1652, 39.9526],
                'Allegheny County, PA': [-79.9959, 40.4689],
                'Montgomery County, PA': [-75.3879, 40.2285],
                'Bucks County, PA': [-75.1299, 40.3368],
                'Delaware County, PA': [-75.4019, 39.9167],
                'Chester County, PA': [-75.6105, 39.9595],
                'Lancaster County, PA': [-76.3055, 40.0379],
                'York County, PA': [-76.7277, 39.9626],
                'Dauphin County, PA': [-76.8841, 40.3706],
                'Washington County, PA': [-80.2462, 40.1900],
                'Berks County, PA': [-75.9264, 40.4158],
                
                // North Carolina counties
                'Mecklenburg County, NC': [-80.8431, 35.2271],
                'Wake County, NC': [-78.6382, 35.7796],
                'Guilford County, NC': [-79.7919, 36.0726],
                'Forsyth County, NC': [-80.2442, 36.0999],
                'Cumberland County, NC': [-78.8284, 35.0481],
                'Durham County, NC': [-78.8986, 35.9940],
                'Buncombe County, NC': [-82.5301, 35.6009],
                'Gaston County, NC': [-81.1873, 35.2621],
                'Union County, NC': [-80.5307, 34.9880],
                'Yancey County, NC': [-82.3065, 35.8987],
                'Harnett County, NC': [-78.8284, 35.3707],
                'Pitt County, NC': [-77.3665, 35.5951],
                'Scotland County, NC': [-79.4803, 34.8414],
                'Warren County, NC': [-78.1081, 36.3969],
                'Northampton County, NC': [-77.3953, 36.4175],
                'Edgecombe County, NC': [-77.6564, 35.9125],
                'Nash County, NC': [-77.9664, 35.9675],
                'Granville County, NC': [-78.8284, 36.3031],
                'Person County, NC': [-78.8284, 36.3903],
                'Martin County, NC': [-77.1664, 35.8442],
                'Halifax County, NC': [-77.6553, 36.2575],
                'Caswell County, NC': [-79.3331, 36.3931],
                'Anson County, NC': [-80.1081, 35.0042],
                'Beaufort County, NC': [-76.6631, 35.4953],
                'Lenoir County, NC': [-77.6414, 35.2403],
                'Gates County, NC': [-76.7014, 36.4442],
                'Pamlico County, NC': [-76.8081, 35.1453],
                'Chowan County, NC': [-76.6414, 36.1303],
                'Vance County, NC': [-78.4081, 36.3642],
                'Washington County, NC': [-76.5953, 35.8381],
                'Pasquotank County, NC': [-76.2514, 36.2953],
                'Greene County, NC': [-77.6081, 35.4853],
                
                // South Carolina counties
                'Greenville County, SC': [-82.3940, 34.8526],
                'Richland County, SC': [-80.9167, 34.0297],
                'Charleston County, SC': [-79.9311, 32.7765],
                'Spartanburg County, SC': [-81.9317, 34.9496],
                'Horry County, SC': [-78.9767, 33.6891],
                'York County, SC': [-81.2420, 34.9723],
                'Berkeley County, SC': [-79.9514, 33.1714],
                'Lexington County, SC': [-81.2362, 33.9026],
                'Anderson County, SC': [-82.6507, 34.5194],
                'Hampton County, SC': [-81.1273, 32.7765],
                'Marlboro County, SC': [-79.6517, 34.6018],
                'Bamberg County, SC': [-81.0301, 33.2668],
                'Aiken County, SC': [-81.7270, 33.5444],
                'Marion County, SC': [-79.4014, 34.0775],
                'Orangeburg County, SC': [-80.9064, 33.4914],
                'Calhoun County, SC': [-80.9064, 33.6742],
                'Williamsburg County, SC': [-79.6517, 33.6203],
                'Allendale County, SC': [-81.3081, 32.9881],
                'Barnwell County, SC': [-81.4564, 33.2664],
                'Dorchester County, SC': [-80.4064, 33.0781],
                
                // Georgia counties
                'Fulton County, GA': [-84.3902, 33.7490],
                'Gwinnett County, GA': [-84.2336, 33.9526],
                'Cobb County, GA': [-84.5514, 33.9526],
                'DeKalb County, GA': [-84.2980, 33.7678],
                'Clayton County, GA': [-84.3615, 33.5416],
                'Chatham County, GA': [-81.0998, 32.0835],
                'Muscogee County, GA': [-84.9877, 32.4609],
                'Richmond County, GA': [-81.9748, 33.4735],
                'Bibb County, GA': [-83.6324, 32.8407],
                'Hall County, GA': [-83.8257, 34.3168],
                'Union County, GA': [-83.9911, 34.8342],
                'Clarke County, GA': [-83.3576, 33.9519],
                'Irwin County, GA': [-83.4252, 31.6029],
                'Charlton County, GA': [-82.0631, 30.7831],
                'Camden County, GA': [-81.6631, 30.9203],
                'Chattooga County, GA': [-85.3453, 34.4753],
                'Rabun County, GA': [-83.4081, 34.8814],
                'Ben Hill County, GA': [-83.2253, 31.7592],
                'Mitchell County, GA': [-84.0581, 31.2253],
                'Decatur County, GA': [-84.5803, 30.8781],
                'Dawson County, GA': [-84.1581, 34.4442],
                'Ware County, GA': [-82.4831, 31.0531],
                'Jefferson County, GA': [-82.4164, 33.0542],
                'Jackson County, GA': [-83.5664, 34.1331],
                'Clarke County, GA': [-83.3576, 33.9519],
                'White County, GA': [-83.7414, 34.6464],
                'Franklin County, GA': [-83.2164, 34.3753],
                'Fannin County, GA': [-84.3414, 34.8642],
                'Barrow County, GA': [-83.7081, 34.0064],
                'Oconee County, GA': [-83.4331, 33.8342],
                'Murray County, GA': [-84.7414, 34.7881],
                'Lowndes County, GA': [-83.2581, 30.8331],
                'Burke County, GA': [-82.0914, 33.0581],
                'Cook County, GA': [-83.4253, 31.1531],
                'Banks County, GA': [-83.4914, 34.3542],
                'Liberty County, GA': [-81.4914, 31.8081],
                'Madison County, GA': [-83.2164, 34.1281],
                'Wayne County, GA': [-81.9164, 31.5503],
                'Oglethorpe County, GA': [-83.0831, 33.8753],
                'Hart County, GA': [-82.9581, 34.3503],
                'Houston County, GA': [-83.6664, 32.4581],
                'Calhoun County, GA': [-84.5081, 31.5253],
                'Miller County, GA': [-84.7414, 31.1631],
                'Dooly County, GA': [-83.8081, 32.1581],
                'Gilmer County, GA': [-84.4414, 34.6914],
                'Spalding County, GA': [-84.2831, 33.2581],
                'Coffee County, GA': [-82.8414, 31.5503],
                'Elbert County, GA': [-82.8664, 34.1164],
                'Habersham County, GA': [-83.5253, 34.6331],
                'Baldwin County, GA': [-83.2414, 33.0664],
                'Bartow County, GA': [-84.8414, 34.2331],
                'Bacon County, GA': [-82.4503, 31.5503],
                'Long County, GA': [-81.7414, 31.7503],
                'Dade County, GA': [-85.5081, 34.8542],
                'Hancock County, GA': [-83.0003, 33.2664],
                'Stewart County, GA': [-84.8331, 32.0753],
                'Worth County, GA': [-83.7414, 31.5503],
                'Dallas County, GA': [-84.8664, 33.9253],
                'Catoosa County, GA': [-85.1331, 34.9003],
                'Forsyth County, GA': [-84.1331, 34.2253],
                'Cherokee County, GA': [-84.4753, 34.2414],
                'Walker County, GA': [-85.3081, 34.7331],
                'Colquitt County, GA': [-83.7664, 31.1914],
                'Atkinson County, GA': [-82.8753, 31.2914],
                'Brantley County, GA': [-81.9831, 31.1914],
                'Clinch County, GA': [-82.7081, 30.9164],
                'Lamar County, GA': [-84.1414, 33.0414],
                'Berrien County, GA': [-83.2253, 31.2753],
                'Walton County, GA': [-83.7081, 33.7831],
                'Effingham County, GA': [-81.3331, 32.3664],
                
                // Maryland counties
                'Montgomery County, MD': [-77.2047, 39.1542],
                'Prince George\'s County, MD': [-76.8476, 38.8329],
                'Baltimore County, MD': [-76.6122, 39.4015],
                'Anne Arundel County, MD': [-76.5022, 39.0004],
                'Howard County, MD': [-76.9312, 39.2507],
                'Harford County, MD': [-76.2983, 39.5362],
                'Frederick County, MD': [-77.4103, 39.4143],
                'Carroll County, MD': [-77.0164, 39.5636],
                'Charles County, MD': [-77.0147, 38.5075],
                'Queen Anne\'s County, MD': [-76.0781, 39.0298],
                'Baltimore City, MD': [-76.6122, 39.2904],
                'Wicomico County, MD': [-75.6105, 38.3668],
                'Washington County, MD': [-77.7620, 39.6037],
                'Worcester County, MD': [-75.3831, 38.2081],
                'Somerset County, MD': [-75.8331, 38.0831],
                'Talbot County, MD': [-76.0831, 38.7503],
                'St. Mary\'s County, MD': [-76.5331, 38.3003],
                
                // Kentucky counties
                'Bell County, KY': [-83.6914, 36.7303],
                'Bracken County, KY': [-84.0914, 38.6914],
                'Fayette County, KY': [-84.4547, 38.0406],
                'Jefferson County, KY': [-85.6581, 38.1864],
                'Fulton County, KY': [-89.0253, 36.5542],
                'Union County, KY': [-87.9414, 37.6581],
                'Clay County, KY': [-83.6914, 37.1581],
                'Christian County, KY': [-87.4914, 36.8914],
                'Daviess County, KY': [-87.1081, 37.7303],
                'Pike County, KY': [-82.3914, 37.4753],
                'Henry County, KY': [-85.1331, 38.4414],
                'Harlan County, KY': [-83.3164, 36.8581],
                'Henderson County, KY': [-87.5753, 37.8081],
                'Whitley County, KY': [-84.1581, 36.7581],
                'Warren County, KY': [-86.4331, 36.9914],
                'McLean County, KY': [-87.2581, 37.5331],
                
                // Ohio counties
                'Lucas County, OH': [-83.5414, 41.6914],
                'Cuyahoga County, OH': [-81.6914, 41.4331],
                'Hamilton County, OH': [-84.5331, 39.1831],
                
                // New York counties
                'St. Lawrence County, NY': [-75.0081, 44.4914],
                'Yates County, NY': [-77.1081, 42.6414],
                'Seneca County, NY': [-76.8081, 42.7831],
                'Albany County, NY': [-73.7914, 42.6581],
                'Schenectady County, NY': [-73.9414, 42.8081],
                'Ontario County, NY': [-77.3081, 42.8581],
                'Wayne County, NY': [-77.0081, 43.1581],
                'Cayuga County, NY': [-76.5664, 42.9164],
                'Erie County, NY': [-78.7914, 42.7914],
                'Chautauqua County, NY': [-79.3664, 42.2581],
                'Cattaraugus County, NY': [-78.7164, 42.2414],
                'Dutchess County, NY': [-73.7414, 41.7414],
                
                // West Virginia counties
                'Greenbrier County, WV': [-80.4331, 37.8581],
                'Tucker County, WV': [-79.5664, 39.1081],
                'Fayette County, WV': [-81.1081, 38.0331],
                'Taylor County, WV': [-80.3081, 39.3331],
                'Pendleton County, WV': [-79.3331, 38.6831],
                'Logan County, WV': [-81.9414, 37.8331],
                'Clay County, WV': [-81.0831, 38.4581],
                'Preston County, WV': [-79.6914, 39.4664],
                'McDowell County, WV': [-81.6581, 37.3831],
                
                // Fallback coordinates for "Not Determined" counties
                'Not Determined, NC': [-79.0193, 35.7596],
                'Not Determined, VA': [-78.1694, 37.7693]
            };

            // Try with normalized county name first
            const key = `${normalizedCounty}, ${state}`;
            if (countyCoords[key]) {
                return countyCoords[key];
            }
            
            // Try with original county name as fallback
            const originalKey = `${county}, ${state}`;
            if (countyCoords[originalKey]) {
                return countyCoords[originalKey];
            }
            
            return null;
        }

        // Initialize state checkboxes
        function initializeStateCheckboxes() {
            const container = document.getElementById('stateSelection');
            if (!container) {
                console.error('State selection container not found');
                return;
            }
            container.innerHTML = '';
            
            console.log(`Initializing state checkboxes for ${allStates.length} states, ${selectedStates.size} selected`);
            
            allStates.forEach(state => {
                const checkbox = document.createElement('div');
                checkbox.className = 'state-checkbox';
                checkbox.innerHTML = `
                    <input type="checkbox" id="state-${state.abbr}" value="${state.abbr}" ${selectedStates.has(state.abbr) ? 'checked' : ''}>
                    <label for="state-${state.abbr}">${state.name} (${state.abbr})</label>
                `;
                container.appendChild(checkbox);
                
                // Add event listener
                checkbox.querySelector('input').addEventListener('change', (e) => {
                    if (e.target.checked) {
                        selectedStates.add(state.abbr);
                    } else {
                        selectedStates.delete(state.abbr);
                    }
                    // Track state selection change
                    trackEvent('state_selection', { 
                        action: e.target.checked ? 'select' : 'deselect',
                        state: state.abbr,
                        totalSelected: selectedStates.size
                    });
                    updateMapDisplay();
                });
            });
        }
        
        // Function to check if a clinic name contains Christian-related keywords
        function isChristianFaithBased(row) {
            const siteName = (useHPSADataset ? row['HPSA Name'] : row['Site Name']) || '';
            const nameLower = siteName.toLowerCase();
            
            // Keywords to search for
            const keywords = [
                'cross', 'ministries', 'ministry', 'jesus', 'jerico', 'jericho', 'christ',
                'christian', 'catholic', 'baptist', 'methodist', 'presbyterian',
                'lutheran', 'episcopal', 'anglican', 'gospel', 'faith', 'faith-based',
                'church', 'chapel', 'mission', 'missions', 'salvation', 'savior', 'saviour',
                'resurrection', 'resurrect', 'holy', 'saint', 'saints', 'divine', 'divinity',
                'blessed', 'blessing', 'prayer', 'pray', 'praying', 'worship', 'worshipping',
                'testament', 'bible', 'biblical', 'scripture', 'scriptures', 'trinity',
                'covenant', 'grace', 'mercy', 'redemption', 'redeem', 'salvation army',
                'good samaritan', 'samaritan'
            ];
            
            // Check if any keyword is found in the name
            return keywords.some(keyword => nameLower.includes(keyword));
        }
        
        // Function to check if a clinic is a correctional facility
        function isCorrectionalFacility(row) {
            const siteName = (useHPSADataset ? row['HPSA Name'] : row['Site Name']) || '';
            const nameLower = siteName.toLowerCase();
            
            // Keywords to search for
            const keywords = [
                'correctional', 'corrections', 'prison', 'jail', 'penitentiary',
                'detention', 'detention center', 'detention facility',
                'incarceration', 'inmate', 'prisoner', 'warden',
                'correctional facility', 'correctional center', 'correctional institution'
            ];
            
            // Check if any keyword is found in the name
            return keywords.some(keyword => nameLower.includes(keyword));
        }
        
        // Function to check if a clinic is on an Indian reservation
        function isIndianReservation(row) {
            const siteName = (useHPSADataset ? row['HPSA Name'] : row['Site Name']) || '';
            const nameLower = siteName.toLowerCase();
            
            // Keywords to search for
            const keywords = [
                'tribal', 'tribe', 'indian', 'native american', 'native',
                'reservation', 'reserve', 'indian health', 'tribal health',
                'indian reservation', 'tribal clinic', 'tribal health center',
                'indian health service', 'ihs', 'bureau of indian affairs',
                'first nations', 'indigenous', 'pueblo', 'navajo', 'cherokee',
                'sioux', 'apache', 'choctaw', 'chickasaw', 'creek', 'seminole'
            ];
            
            // Check if any keyword is found in the name
            return keywords.some(keyword => nameLower.includes(keyword));
        }
        
        // Function to filter data based on requirements (for pre-loading)
        function filterDataForPreload(data) {
            if (useHPSADataset) {
                // Filter HPSA Dashboard dataset - all states, score between 21 and 25 (inclusive)
                return data.filter(row => {
                    // Check Discipline
                    if (row.Discipline !== 'Primary Care') {
                        return false;
                    }
                    
                    // Check HPSA Score (preload range 21-25)
                    const score = parseFloat(row['HPSA Score']) || 0;
                    if (score < 21 || score > 25) {
                        return false;
                    }
                    
                    // Check state (convert full name to abbreviation if needed)
                    let stateAbbr = row.State;
                    if (stateNameToAbbr[stateAbbr]) {
                        stateAbbr = stateNameToAbbr[stateAbbr];
                    }
                    
                    return allStates.some(s => s.abbr === stateAbbr);
                });
            } else {
                // Filter Data Explorer dataset - all states, score 21 or 22
                return data.filter(row => {
                    // Check if state is in available states
                    if (!allStates.some(s => s.abbr === row.State)) {
                        return false;
                    }
                    
                    // Check if HPSA Score by Discipline contains Primary Care: 21 or Primary Care: 22
                    const hpsaScore = row['HPSA Score by Discipline'] || '';
                    return hpsaScore.includes('Primary Care: 21') || hpsaScore.includes('Primary Care: 22');
                });
            }
        }
        
        // Function to filter data based on requirements (for display)
        function filterData(data) {
            if (useHPSADataset) {
                // Filter HPSA Dashboard dataset
                return data.filter(row => {
                    // Check Discipline
                    if (row.Discipline !== 'Primary Care') {
                        return false;
                    }
                    
                    // Check HPSA Score (must be between min and max, inclusive)
                    const score = parseFloat(row['HPSA Score']) || 0;
                    if (score < hpsaScoreMin || score > hpsaScoreMax) {
                        return false;
                    }
                    
                    // Check state (convert full name to abbreviation if needed)
                    let stateAbbr = row.State;
                    if (stateNameToAbbr[stateAbbr]) {
                        stateAbbr = stateNameToAbbr[stateAbbr];
                    }
                    
                    if (!selectedStates.has(stateAbbr)) {
                        return false;
                    }
                    
                    // Check Christian filter if enabled
                    if (filterChristianOnly && !isChristianFaithBased(row)) {
                        return false;
                    }
                    
                    // Exclude correctional facilities if filter is enabled
                    if (filterOutCorrectional && isCorrectionalFacility(row)) {
                        return false;
                    }
                    
                    // Exclude Indian reservations if filter is enabled
                    if (filterOutIndianReservations && isIndianReservation(row)) {
                        return false;
                    }
                    
                    return true;
                });
            } else {
                // Filter Data Explorer dataset
                return data.filter(row => {
                    // Check if state is in selected states
                    if (!selectedStates.has(row.State)) {
                        return false;
                    }
                    
                    // Check if HPSA Score by Discipline contains Primary Care: 21 or Primary Care: 22
                    const hpsaScore = row['HPSA Score by Discipline'] || '';
                    if (!hpsaScore.includes('Primary Care: 21') && !hpsaScore.includes('Primary Care: 22')) {
                        return false;
                    }
                    
                    // Check Christian filter if enabled
                    if (filterChristianOnly && !isChristianFaithBased(row)) {
                        return false;
                    }
                    
                    // Exclude correctional facilities if filter is enabled
                    if (filterOutCorrectional && isCorrectionalFacility(row)) {
                        return false;
                    }
                    
                    // Exclude Indian reservations if filter is enabled
                    if (filterOutIndianReservations && isIndianReservation(row)) {
                        return false;
                    }
                    
                    return true;
                });
            }
        }

        // Function to clear all markers
        function clearMarkers() {
            currentMarkers.forEach(marker => marker.remove());
            currentMarkers = [];
        }
        
        // Function to get state abbreviation from row
        function getStateAbbr(row) {
            if (useHPSADataset) {
                let stateAbbr = row.State;
                if (stateNameToAbbr[stateAbbr]) {
                    stateAbbr = stateNameToAbbr[stateAbbr];
                }
                return stateAbbr;
            } else {
                return row.State;
            }
        }
        
        // Function to update progress bar
        function updateProgressBar(current, total, stage = '') {
            const progressBar = document.getElementById('progressBar');
            const progressText = document.getElementById('progressText');
            const loadingText = document.getElementById('loadingText');
            
            const percentage = total > 0 ? Math.round((current / total) * 100) : 0;
            progressBar.style.width = `${percentage}%`;
            progressBar.textContent = percentage > 5 ? `${percentage}%` : '';
            
            const stageText = stage ? ` - ${stage}` : '';
            loadingText.textContent = `Loading and geocoding data...${stageText}`;
            progressText.textContent = `${percentage}% (${current} / ${total} records)`;
        }
        
        // Function to pre-load all markers and store by state
        async function preloadMarkers(data) {
            preloadedMarkers = {};
            const locationGroups = {};
            
            const totalRecords = data.length;
            console.log(`Pre-loading ${totalRecords} records...`);
            let processed = 0;
            let geocoded = 0;
            let cacheHits = 0;
            let apiCalls = 0;
            
            // Update progress bar at start
            updateProgressBar(0, totalRecords, 'Starting...');
            
            // Group sites by location
            for (const row of data) {
                let coordinates = null;
                
                if (useHPSADataset) {
                    // Use geocoding for HPSA dataset
                    const cacheKey = createCacheKey(row);
                    const wasCached = cacheKey && geocodingCache.has(cacheKey);
                    
                    coordinates = await geocodeLocation(row);
                    
                    if (coordinates) {
                        geocoded++;
                        // Track cache hits vs API calls
                        if (wasCached) {
                            cacheHits++;
                        } else {
                            apiCalls++;
                        }
                    }
                    
                    if (!coordinates) {
                        processed++;
                        // Update progress every 10 records for smoother progress
                        if (processed % 10 === 0 || processed === totalRecords) {
                            const cacheInfo = cacheHits > 0 ? ` (${cacheHits} from cache, ${apiCalls} API calls)` : '';
                            updateProgressBar(processed, totalRecords, `Geocoding...${cacheInfo}`);
                        }
                        continue;
                    }
                } else {
                    // Use county coordinates for Data Explorer dataset
                    coordinates = getCountyCoordinates(row.County, row.State);
                    if (!coordinates) {
                        processed++;
                        // Update progress every 10 records for smoother progress
                        if (processed % 10 === 0 || processed === totalRecords) {
                            updateProgressBar(processed, totalRecords, 'Processing...');
                        }
                        continue;
                    }
                    geocoded++;
                }
                
                if (coordinates && coordinates.length === 2 && coordinates[0] && coordinates[1]) {
                    const stateAbbr = getStateAbbr(row);
                    const key = `${coordinates[0]},${coordinates[1]}`;
                    
                    if (!locationGroups[key]) {
                        locationGroups[key] = {
                            coordinates: coordinates,
                            sites: [],
                            state: stateAbbr
                        };
                    }
                    locationGroups[key].sites.push(row);
                }
                
                processed++;
                // Update progress every 10 records for smoother progress
                if (processed % 10 === 0 || processed === totalRecords) {
                    if (useHPSADataset) {
                        const cacheInfo = cacheHits > 0 ? ` (${cacheHits} from cache, ${apiCalls} API calls)` : '';
                        updateProgressBar(processed, totalRecords, `Geocoding... (${geocoded} successful)${cacheInfo}`);
                    } else {
                        updateProgressBar(processed, totalRecords, 'Processing...');
                    }
                }
            }
            
            if (useHPSADataset) {
                console.log(`Geocoding complete: ${geocoded} successful (${cacheHits} from cache, ${apiCalls} API calls)`);
            }
            
            // Update progress for marker creation
            const totalLocations = Object.keys(locationGroups).length;
            updateProgressBar(totalRecords, totalRecords, `Creating ${totalLocations} markers...`);
            
            // Create markers for each location group and store by state
            let markersCreated = 0;
            Object.values(locationGroups).forEach((group, index) => {
                const { coordinates, sites, state } = group;
                
                if (!preloadedMarkers[state]) {
                    preloadedMarkers[state] = [];
                }
                
                if (sites.length === 1) {
                    // Single site - create normal marker
                    const site = sites[0];
                    const popupContent = createPopupContent(site);
                    
                    const marker = new mapboxgl.Marker({
                        color: '#ff6b6b'
                    })
                    .setLngLat(coordinates)
                    .setPopup(new mapboxgl.Popup().setHTML(popupContent));
                    
                    // Store row data with marker for filtering
                    marker._rowData = site;
                    
                    preloadedMarkers[state].push(marker);
                    markersCreated++;
                } else {
                    // Multiple sites - create cluster marker
                    const popupContent = createClusterPopupContent(sites, coordinates);
                    
                    const marker = new mapboxgl.Marker({
                        color: '#ff4444',
                        scale: 1.2
                    })
                    .setLngLat(coordinates)
                    .setPopup(new mapboxgl.Popup({ maxWidth: '400px' }).setHTML(popupContent));
                    
                    // Add count label
                    const el = document.createElement('div');
                    el.className = 'marker-cluster';
                    el.style.cssText = `
                        background-color: #ff4444;
                        color: white;
                        border-radius: 50%;
                        width: 30px;
                        height: 30px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-weight: bold;
                        font-size: 12px;
                        border: 2px solid white;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                        position: absolute;
                        top: -15px;
                        right: -15px;
                    `;
                    el.textContent = sites.length;
                    
                    const clusterMarker = new mapboxgl.Marker(el)
                        .setLngLat(coordinates)
                        .setPopup(new mapboxgl.Popup({ maxWidth: '400px' }).setHTML(popupContent));
                    
                    // Store row data with markers for filtering
                    marker._rowData = sites;
                    clusterMarker._rowData = sites;
                    
                    preloadedMarkers[state].push(marker);
                    preloadedMarkers[state].push(clusterMarker);
                    markersCreated++;
                }
                
                // Update progress every 50 markers
                if ((index + 1) % 50 === 0 || (index + 1) === totalLocations) {
                    updateProgressBar(totalRecords, totalRecords, `Creating markers... (${markersCreated} created)`);
                }
            });
            
            // Final update
            updateProgressBar(totalRecords, totalRecords, 'Complete!');
            console.log(`Pre-loaded markers by state:`, Object.keys(preloadedMarkers).map(state => `${state}: ${preloadedMarkers[state].length}`).join(', '));
            
            // Hide loading indicator after showing "Complete!"
            setTimeout(() => {
                const loadingIndicator = document.getElementById('loadingIndicator');
                if (loadingIndicator) {
                    loadingIndicator.classList.remove('active');
                }
            }, 1000);
        }
        
        // Function to update state boundaries visualization
        function updateStateBoundaries() {
            if (!map.getSource('states')) {
                return; // States source not loaded yet
            }
            
            // Map state abbreviations to full names for filtering (using allStates array)
            const stateNameMap = {};
            allStates.forEach(state => {
                stateNameMap[state.abbr] = state.name;
            });
            
            const selectedStateNames = Array.from(selectedStates).map(abbr => stateNameMap[abbr]).filter(Boolean);
            
            // Update state fill layer to show all states with conditional coloring
            if (map.getLayer('state-fill')) {
                // Remove filter so all states are shown
                map.setFilter('state-fill', null);
                // Update paint properties to show selected vs unselected
                map.setPaintProperty('state-fill', 'fill-color', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    '#4CAF50', // Green for selected
                    '#E0E0E0'  // Light gray for unselected
                ]);
                map.setPaintProperty('state-fill', 'fill-opacity', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    0.15, // Selected
                    0.05  // Unselected (very light)
                ]);
            }
            
            // Update state boundaries to highlight selected states
            if (map.getLayer('state-boundaries')) {
                map.setPaintProperty('state-boundaries', 'line-color', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    '#4CAF50',  // Green for selected
                    '#666'      // Darker gray for unselected (more visible)
                ]);
                map.setPaintProperty('state-boundaries', 'line-width', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    3,  // Thicker for selected
                    2   // Bold for unselected (more visible)
                ]);
                map.setPaintProperty('state-boundaries', 'line-opacity', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    1.0,  // Fully opaque for selected
                    0.9   // More visible for unselected
                ]);
            }
            
            // Update hover layer color if a state is currently being hovered
            if (map.getLayer('state-hover') && hoveredStateName) {
                map.setPaintProperty('state-hover', 'fill-color', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    '#FF9800', // Orange for selected
                    '#2196F3'  // Blue for unselected
                ]);
            }
        }
        
        // Function to update map display based on selected states
        function updateMapDisplay() {
            clearMarkers();
            currentMarkers = [];
            
            console.log('updateMapDisplay called');
            console.log('Selected states:', Array.from(selectedStates));
            console.log('Preloaded markers states:', Object.keys(preloadedMarkers));
            console.log('Preloaded markers counts:', Object.keys(preloadedMarkers).map(state => `${state}: ${preloadedMarkers[state].length}`));
            
            // Show markers for selected states
            selectedStates.forEach(stateAbbr => {
                if (preloadedMarkers[stateAbbr]) {
                    console.log(`Adding markers for ${stateAbbr}: ${preloadedMarkers[stateAbbr].length} markers`);
                    preloadedMarkers[stateAbbr].forEach(marker => {
                        // Check Christian filter if enabled
                        if (filterChristianOnly) {
                            const rowData = marker._rowData;
                            if (Array.isArray(rowData)) {
                                // Cluster marker - check if any site in cluster matches
                                const hasChristianSite = rowData.some(site => isChristianFaithBased(site));
                                if (!hasChristianSite) {
                                    return; // Skip this marker
                                }
                            } else {
                                // Single marker - check if site matches
                                if (!isChristianFaithBased(rowData)) {
                                    return; // Skip this marker
                                }
                            }
                        }
                        
                        // Exclude correctional facilities if filter is enabled
                        if (filterOutCorrectional) {
                            const rowData = marker._rowData;
                            if (Array.isArray(rowData)) {
                                // Cluster marker - check if any site in cluster is correctional
                                const hasCorrectionalSite = rowData.some(site => isCorrectionalFacility(site));
                                if (hasCorrectionalSite) {
                                    return; // Skip this marker
                                }
                            } else {
                                // Single marker - check if site is correctional
                                if (isCorrectionalFacility(rowData)) {
                                    return; // Skip this marker
                                }
                            }
                        }
                        
                        // Exclude Indian reservations if filter is enabled
                        if (filterOutIndianReservations) {
                            const rowData = marker._rowData;
                            if (Array.isArray(rowData)) {
                                // Cluster marker - check if any site in cluster is Indian reservation
                                const hasIndianReservationSite = rowData.some(site => isIndianReservation(site));
                                if (hasIndianReservationSite) {
                                    return; // Skip this marker
                                }
                            } else {
                                // Single marker - check if site is Indian reservation
                                if (isIndianReservation(rowData)) {
                                    return; // Skip this marker
                                }
                            }
                        }
                        
                        marker.addTo(map);
                        currentMarkers.push(marker);
                    });
                } else {
                    console.log(`No markers found for state: ${stateAbbr}`);
                }
            });
            
            // Update state boundaries visualization
            updateStateBoundaries();
            
            let filterInfo = [];
            if (filterChristianOnly) filterInfo.push('Christian faith-based only');
            if (filterOutCorrectional) filterInfo.push('Excluding correctional facilities');
            if (filterOutIndianReservations) filterInfo.push('Excluding Indian reservations');
            const filterText = filterInfo.length > 0 ? ` (${filterInfo.join(', ')})` : '';
            console.log(`Displaying ${currentMarkers.length} markers for ${selectedStates.size} selected states${filterText}`);
            
            if (currentMarkers.length === 0 && Object.keys(preloadedMarkers).length > 0) {
                console.warn('No markers displayed but preloadedMarkers has data. Check state abbreviation matching.');
                console.log('Available states in preloadedMarkers:', Object.keys(preloadedMarkers));
                console.log('Selected states:', Array.from(selectedStates));
            }
            
            // Note: Map bounds are not automatically adjusted to preserve user's current view
        }
        
        // Function to add markers to map with clustering (legacy - for non-preloaded mode)
        async function addMarkersToMap(data) {
            clearMarkers();
            let markersAdded = 0;
            const locationGroups = {};
            
            // Group sites by location
            for (const row of data) {
                let coordinates = null;
                
                if (useHPSADataset) {
                    // Use geocoding for HPSA dataset
                    coordinates = await geocodeLocation(row);
                    if (!coordinates) {
                        console.log(`Could not geocode location for: ${row['HPSA Name'] || 'Unknown'}`);
                        continue;
                    }
                } else {
                    // Use county coordinates for Data Explorer dataset
                    coordinates = getCountyCoordinates(row.County, row.State);
                    if (!coordinates) {
                        console.log(`No coordinates found for "${row.County}", "${row.State}"`);
                        continue;
                    }
                }
                
                if (coordinates && coordinates.length === 2 && coordinates[0] && coordinates[1]) {
                    const key = `${coordinates[0]},${coordinates[1]}`;
                    if (!locationGroups[key]) {
                        locationGroups[key] = {
                            coordinates: coordinates,
                            sites: []
                        };
                    }
                    locationGroups[key].sites.push(row);
                }
            }
            
            // Create markers for each location group
            Object.values(locationGroups).forEach(group => {
                const { coordinates, sites } = group;
                
                if (sites.length === 1) {
                    // Single site - create normal marker
                    const site = sites[0];
                    const popupContent = createPopupContent(site);
                    
                    const marker = new mapboxgl.Marker({
                        color: '#ff6b6b'
                    })
                    .setLngLat(coordinates)
                    .setPopup(new mapboxgl.Popup().setHTML(popupContent))
                    .addTo(map);
                    
                    currentMarkers.push(marker);
                    markersAdded++;
                } else {
                    // Multiple sites - create cluster marker
                    const popupContent = createClusterPopupContent(sites, coordinates);
                    
                    const marker = new mapboxgl.Marker({
                        color: '#ff4444',
                        scale: 1.2
                    })
                    .setLngLat(coordinates)
                    .setPopup(new mapboxgl.Popup({ maxWidth: '400px' }).setHTML(popupContent))
                    .addTo(map);
                    
                    // Add count label
                    const el = document.createElement('div');
                    el.className = 'marker-cluster';
                    el.style.cssText = `
                        background-color: #ff4444;
                        color: white;
                        border-radius: 50%;
                        width: 30px;
                        height: 30px;
                        display: flex;
                        align-items: center;
                        justify-content: center;
                        font-weight: bold;
                        font-size: 12px;
                        border: 2px solid white;
                        box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                        position: absolute;
                        top: -15px;
                        right: -15px;
                    `;
                    el.textContent = sites.length;
                    
                    const clusterMarker = new mapboxgl.Marker(el)
                        .setLngLat(coordinates)
                        .setPopup(new mapboxgl.Popup({ maxWidth: '400px' }).setHTML(popupContent))
                        .addTo(map);
                    
                    currentMarkers.push(marker);
                    currentMarkers.push(clusterMarker);
                    markersAdded++;
                }
            });
            
            console.log(`Added ${markersAdded} markers to the map (${Object.keys(locationGroups).length} unique locations)`);
        }
        
        // Function to create popup content for single site
        function createPopupContent(site) {
            if (useHPSADataset) {
                // HPSA Dashboard dataset popup
                return `
                    <div class="popup-title">${site['HPSA Name'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">HPSA ID:</span> ${site['HPSA ID'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">HPSA Score:</span> ${site['HPSA Score'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">HPSA Type:</span> ${site['HPSA Type (Category)'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">HPSA Sub-Type:</span> ${site['HPSA Sub -Type'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">HPSA Status:</span> ${site['HPSA Status'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">Rural Status:</span> ${site['Rural Status'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">Designation Date:</span> ${site['Designation Date'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">Last Update:</span> ${site['Last Update Date'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">Population:</span> ${site['HPSA Designation Population'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">Address:</span> ${site['HPSA Facility Address'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">City/State:</span> ${site['HPSA Facility City and State'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">ZIP:</span> ${site['HPSA Facility ZIP Code'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">County:</span> ${site['Proper County Name and State Abbreviation'] || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">State:</span> ${site.State || 'N/A'}</div>
                    <div class="popup-info"><span class="popup-label">HHS Region:</span> ${site['HHS Region'] || 'N/A'}</div>
                `;
            } else {
                // Data Explorer dataset popup
                return `
                    <div class="popup-title">${site['Site Name']}</div>
                    <div class="popup-info">
                        <span class="popup-label">UDS #:</span> ${site['UDS #']}
                    </div>
                    <div class="popup-info">
                        <span class="popup-label">NHSC Approved:</span> ${site['Is NHSC Approved Site']}
                    </div>
                    <div class="popup-info">
                        <span class="popup-label">Vacancies:</span> ${site.Vacancies}
                    </div>
                    <div class="popup-info">
                        <span class="popup-label">NHSC Clinicians:</span> ${site['# of NHSC Clinicians']}
                    </div>
                    <div class="popup-info">
                        <span class="popup-label">HPSA Score:</span> ${site['HPSA Score by Discipline']}
                    </div>
                    <div class="popup-info">
                        <span class="popup-label">Location:</span> ${site.County}, ${site.State}
                    </div>
                `;
            }
        }
        
        // Function to create popup content for clustered sites
        function createClusterPopupContent(sites, coordinates) {
            const siteList = sites.map(site => {
                if (useHPSADataset) {
                    return `
                        <div class="cluster-site" style="margin-bottom: 10px; padding: 8px; border-bottom: 1px solid #eee;">
                            <div class="popup-title" style="font-size: 14px; margin-bottom: 4px;">${site['HPSA Name'] || 'N/A'}</div>
                            <div class="popup-info" style="font-size: 12px;">
                                <span class="popup-label">HPSA ID:</span> ${site['HPSA ID'] || 'N/A'} | 
                                <span class="popup-label">Score:</span> ${site['HPSA Score'] || 'N/A'}
                            </div>
                            <div class="popup-info" style="font-size: 12px;">
                                <span class="popup-label">Type:</span> ${site['HPSA Type (Category)'] || 'N/A'} | 
                                <span class="popup-label">Status:</span> ${site['HPSA Status'] || 'N/A'}
                            </div>
                            <div class="popup-info" style="font-size: 12px;">
                                <span class="popup-label">Location:</span> ${site['HPSA Facility City and State'] || site['Proper County Name and State Abbreviation'] || 'N/A'}
                            </div>
                        </div>
                    `;
                } else {
                    return `
                        <div class="cluster-site" style="margin-bottom: 10px; padding: 8px; border-bottom: 1px solid #eee;">
                            <div class="popup-title" style="font-size: 14px; margin-bottom: 4px;">${site['Site Name']}</div>
                            <div class="popup-info" style="font-size: 12px;">
                                <span class="popup-label">UDS #:</span> ${site['UDS #']}
                            </div>
                            <div class="popup-info" style="font-size: 12px;">
                                <span class="popup-label">Vacancies:</span> ${site.Vacancies} | 
                                <span class="popup-label">Clinicians:</span> ${site['# of NHSC Clinicians']}
                            </div>
                            <div class="popup-info" style="font-size: 12px;">
                                <span class="popup-label">HPSA Score:</span> ${site['HPSA Score by Discipline']}
                            </div>
                        </div>
                    `;
                }
            }).join('');
            
            const locationText = useHPSADataset 
                ? `${sites[0]['Proper County Name and State Abbreviation'] || sites[0].State || 'Unknown'}`
                : `${sites[0].County}, ${sites[0].State}`;
            
            return `
                <div class="cluster-popup">
                    <div class="popup-title" style="margin-bottom: 10px; color: #ff4444;">
                        ${sites.length} ${useHPSADataset ? 'HPSA Sites' : 'NHSC Sites'} in ${locationText}
                    </div>
                    <div class="sites-list" style="max-height: 300px; overflow-y: auto;">
                        ${siteList}
                    </div>
                </div>
            `;
        }

        // Function to pre-load all data
        async function preloadData() {
            const fileName = useHPSADataset ? 'HPSA_DASHBOARD_DATASET.csv' : 'Data_Explorer_Dataset.csv';
            const loadingIndicator = document.getElementById('loadingIndicator');
            const progressBar = document.getElementById('progressBar');
            
            try {
                // Reset progress bar
                progressBar.style.width = '0%';
                progressBar.textContent = '';
                loadingIndicator.classList.add('active');
                
                // Load geocoding cache first (only for HPSA dataset)
                if (useHPSADataset) {
                    updateProgressBar(0, 0, 'Loading geocoding cache...');
                    await loadGeocodingCache();
                }
                
                updateProgressBar(0, 0, 'Loading CSV file...');
                
                const response = await fetch(fileName);
                if (!response.ok) {
                    throw new Error(`HTTP error! status: ${response.status}`);
                }
                const csvText = await response.text();
                
                console.log(`Loading ${fileName}, length:`, csvText.length);
                updateProgressBar(0, 0, 'Parsing CSV...');
                
                csvData = parseCSV(csvText);
                console.log(`Loaded ${csvData.length} total records`);
                
                // Extract and display last updated date (for HPSA dataset)
                if (useHPSADataset && csvData.length > 0) {
                    let latestDate = null;
                    csvData.forEach(row => {
                        const updateDate = row['Last Update Date'];
                        if (updateDate) {
                            // Parse date (format: MM/DD/YYYY)
                            const dateParts = updateDate.split('/');
                            if (dateParts.length === 3) {
                                const date = new Date(parseInt(dateParts[2]), parseInt(dateParts[0]) - 1, parseInt(dateParts[1]));
                                if (!latestDate || date > latestDate) {
                                    latestDate = date;
                                }
                            }
                        }
                    });
                    
                    if (latestDate) {
                        const formattedDate = latestDate.toLocaleDateString('en-US', { 
                            year: 'numeric', 
                            month: 'long', 
                            day: 'numeric' 
                        });
                        document.getElementById('lastUpdatedDate').textContent = formattedDate;
                        document.getElementById('lastUpdatedInfo').style.display = 'block';
                    }
                }
                
                // Filter for pre-loading (all states, score 21-25)
                const filteredData = filterDataForPreload(csvData);
                console.log(`Filtered to ${filteredData.length} records for pre-loading (all states, score 21-25)`);
                
                // Store preloaded data for later filtering
                preloadedData = filteredData;
                
                // Pre-load all markers
                await preloadMarkers(filteredData);
                
                // Save geocoding cache if we have new results (only for HPSA dataset)
                if (useHPSADataset && newGeocodingResults.length > 0) {
                    updateProgressBar(filteredData.length, filteredData.length, 'Saving geocoding cache...');
                    await saveGeocodingCache();
                }
                
                // Update display with selected states
                console.log(`Pre-loaded markers for states:`, Object.keys(preloadedMarkers));
                console.log(`Selected states:`, Array.from(selectedStates));
                updateMapDisplay();
                
                // Loading indicator is already hidden by preloadMarkers when it shows "Complete!"
                
                // Track successful data load
                trackEvent('data_load_complete', {
                    dataset: useHPSADataset ? 'HPSA' : 'Data Explorer',
                    totalRecords: csvData.length,
                    filteredRecords: filteredData.length,
                    markersCreated: Object.keys(preloadedMarkers).reduce((sum, state) => sum + preloadedMarkers[state].length, 0)
                });
                
                console.log('Pre-loading complete!');
            } catch (error) {
                console.error('Error loading CSV:', error);
                alert(`Error loading data: ${error.message}`);
                loadingIndicator.classList.remove('active');
            }
        }
        
        // Function to filter preloaded markers by score and update display
        function filterByScore() {
            if (!preloadedData || !useHPSADataset) {
                updateMapDisplay();
                return;
            }
            
            // Re-filter preloaded data by score
            const filteredData = filterData(preloadedData);
            
            // Clear existing markers
            clearMarkers();
            preloadedMarkers = {};
            
            // Re-create markers with new score filter
            preloadMarkers(filteredData).then(() => {
                updateMapDisplay();
            });
        }
        
        // Event handlers for controls
        // Dataset toggle commented out - always using HPSA Dashboard
        /*
        document.getElementById('datasetToggle').addEventListener('click', () => {
            useHPSADataset = !useHPSADataset;
            const toggle = document.getElementById('datasetToggle');
            if (useHPSADataset) {
                toggle.classList.add('active');
                document.getElementById('hpsaScoreControl').style.display = 'block';
            } else {
                toggle.classList.remove('active');
                document.getElementById('hpsaScoreControl').style.display = 'none';
            }
            // Track dataset toggle
            trackEvent('dataset_toggle', { dataset: useHPSADataset ? 'HPSA' : 'Data Explorer' });
            // Clear preloaded data when switching datasets
            preloadedData = null;
            preloadedMarkers = {};
            clearMarkers();
        });
        */
        
        // Min slider event handler
        const minSlider = document.getElementById('hpsaScoreMinSlider');
        if (minSlider) {
            minSlider.addEventListener('input', (e) => {
            const newMin = parseInt(e.target.value);
            // Ensure min doesn't exceed max
            if (newMin > hpsaScoreMax) {
                hpsaScoreMin = hpsaScoreMax;
                document.getElementById('hpsaScoreMinSlider').value = hpsaScoreMax;
            } else {
                hpsaScoreMin = newMin;
            }
            document.getElementById('scoreMinValue').textContent = hpsaScoreMin;
            document.getElementById('minLabel').textContent = hpsaScoreMin;
            // Track score filter change
            trackEvent('score_filter_change', { min: hpsaScoreMin, max: hpsaScoreMax });
            // Update display if data is preloaded
            if (preloadedData) {
                filterByScore();
            }
        });
        } else {
            console.error('hpsaScoreMinSlider not found');
        }
        
        // Max slider event handler
        const maxSlider = document.getElementById('hpsaScoreMaxSlider');
        if (maxSlider) {
            maxSlider.addEventListener('input', (e) => {
            const newMax = parseInt(e.target.value);
            // Ensure max doesn't go below min
            if (newMax < hpsaScoreMin) {
                hpsaScoreMax = hpsaScoreMin;
                document.getElementById('hpsaScoreMaxSlider').value = hpsaScoreMin;
            } else {
                hpsaScoreMax = newMax;
            }
            document.getElementById('scoreMaxValue').textContent = hpsaScoreMax;
            document.getElementById('maxLabel').textContent = hpsaScoreMax;
            // Track score filter change
            trackEvent('score_filter_change', { min: hpsaScoreMin, max: hpsaScoreMax });
            // Update display if data is preloaded
            if (preloadedData) {
                filterByScore();
            }
        });
        } else {
            console.error('hpsaScoreMaxSlider not found');
        }
        
        // Data loads automatically on page load (preloadData() called at bottom of script)
        
        const selectAllBtn = document.getElementById('selectAllStates');
        if (selectAllBtn) {
            selectAllBtn.addEventListener('click', () => {
            selectedStates = new Set(allStates.map(s => s.abbr));
            trackEvent('state_selection', { action: 'select_all', count: selectedStates.size });
            initializeStateCheckboxes();
            updateMapDisplay();
        });
        } else {
            console.error('selectAllStates button not found');
        }
        
        const deselectAllBtn = document.getElementById('deselectAllStates');
        if (deselectAllBtn) {
            deselectAllBtn.addEventListener('click', () => {
            selectedStates.clear();
            trackEvent('state_selection', { action: 'deselect_all', count: 0 });
            initializeStateCheckboxes();
            updateMapDisplay();
        });
        } else {
            console.error('deselectAllStates button not found');
        }
        
        // Christian filter toggle
        const christianToggle = document.getElementById('christianFilterToggle');
        if (christianToggle) {
            christianToggle.addEventListener('click', () => {
            filterChristianOnly = !filterChristianOnly;
            const toggle = document.getElementById('christianFilterToggle');
            if (filterChristianOnly) {
                toggle.classList.add('active');
            } else {
                toggle.classList.remove('active');
            }
            // Track filter change
            trackEvent('filter_change', { filter: 'christian', enabled: filterChristianOnly });
            // Update display if data is preloaded
            if (preloadedData) {
                updateMapDisplay();
            }
        });
        } else {
            console.error('christianFilterToggle not found');
        }
        
        // Correctional filter toggle
        const correctionalToggle = document.getElementById('correctionalFilterToggle');
        if (correctionalToggle) {
            correctionalToggle.addEventListener('click', () => {
            filterOutCorrectional = !filterOutCorrectional;
            const toggle = document.getElementById('correctionalFilterToggle');
            if (filterOutCorrectional) {
                toggle.classList.add('active');
            } else {
                toggle.classList.remove('active');
            }
            // Track filter change
            trackEvent('filter_change', { filter: 'correctional', enabled: filterOutCorrectional });
            // Update display if data is preloaded
            if (preloadedData) {
                updateMapDisplay();
            }
        });
        } else {
            console.error('correctionalFilterToggle not found');
        }
        
        // Indian reservation filter toggle
        const indianReservationToggle = document.getElementById('indianReservationFilterToggle');
        if (indianReservationToggle) {
            indianReservationToggle.addEventListener('click', () => {
            filterOutIndianReservations = !filterOutIndianReservations;
            const toggle = document.getElementById('indianReservationFilterToggle');
            if (filterOutIndianReservations) {
                toggle.classList.add('active');
            } else {
                toggle.classList.remove('active');
            }
            // Track filter change
            trackEvent('filter_change', { filter: 'indian_reservation', enabled: filterOutIndianReservations });
            // Update display if data is preloaded
            if (preloadedData) {
                updateMapDisplay();
            }
        });
        } else {
            console.error('indianReservationFilterToggle not found');
        }
        
        // Add navigation controls
        map.addControl(new mapboxgl.NavigationControl());
        
        // Ensure HPSA Score Control is visible (always using HPSA Dashboard)
        document.getElementById('hpsaScoreControl').style.display = 'block';
        
        // Controls toggle button
        const controlsToggle = document.getElementById('controlsToggle');
        const controls = document.getElementById('controls');
        if (controlsToggle && controls) {
            controlsToggle.addEventListener('click', () => {
                const isHidden = controls.classList.contains('hidden');
                if (isHidden) {
                    controls.classList.remove('hidden');
                    controlsToggle.textContent = '☰ Filters';
                } else {
                    controls.classList.add('hidden');
                    controlsToggle.textContent = '☰ Show Filters';
                }
            });
        }
        
        // Initialize state checkboxes immediately (script is at end of body, so DOM is ready)
        // Use a small delay to ensure all elements are fully rendered
        setTimeout(() => {
            if (document.getElementById('stateSelection')) {
                initializeStateCheckboxes();
            } else {
                console.error('State selection container not found on page load');
            }
        }, 0);
        
        // Track page load
        trackEvent('page_view', { 
            dataset: useHPSADataset ? 'HPSA' : 'Data Explorer',
            initialStates: Array.from(selectedStates)
        });
        
        // Load initial data
        preloadData();
