
        function trackEvent(eventName, eventParams = {}) {
            if (window.firebaseAnalytics) {
                try {
                    window.firebaseAnalytics.logEvent(eventName, eventParams);
                } catch (error) {
                    console.log('Analytics tracking error:', error);
                }
            }
        }

        mapboxgl.accessToken = 'pk.eyJ1Ijoicmpha2llbCIsImEiOiJjbWhxczZ6dXgwenExMmlweGloOTl4ZTNpIn0.QbIqabo219TmdaQmtGps1A';

        const map = new mapboxgl.Map({
            container: 'map',
            style: 'mapbox://styles/mapbox/streets-v12',
            center: [-85, 35],
            zoom: 5
        });

        map.on('error', (e) => {
            console.error('Map error:', e);
        });

        map.on('load', () => {

            map.addSource('states', {
                type: 'geojson',
                data: 'https://raw.githubusercontent.com/PublicaMundi/MappingAPI/master/data/geojson/us-states.json'
            });
            
            map.once('data', (e) => {
                if (e.sourceId === 'states' && e.isSourceLoaded) {
                    updateStateBoundaries();
                }
            });
            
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

            map.addLayer({
                id: 'state-fill',
                type: 'fill',
                source: 'states',
                paint: {
                    'fill-color': [
                        'case',
                        ['in', ['get', 'name'], ['literal', []]], 
                        '#4CAF50', 
                        '#E0E0E0'  
                    ],
                    'fill-opacity': [
                        'case',
                        ['in', ['get', 'name'], ['literal', []]], 
                        0.15, 
                        0.05  
                    ]
                }
            }, 'waterway-label'); 

            map.addLayer({
                id: 'state-hover',
                type: 'fill',
                source: 'states',
                paint: {
                    'fill-color': [
                        'case',
                        ['in', ['get', 'name'], ['literal', []]], 
                        '#FF9800', 
                        '#2196F3'  
                    ],
                    'fill-opacity': 0.4
                },
                filter: ['==', 'name', '']
            });

            function getSelectedStateNames() {
                const stateNameMap = {};
                allStates.forEach(state => {
                    stateNameMap[state.abbr] = state.name;
                });
                return Array.from(selectedStates).map(abbr => stateNameMap[abbr]).filter(Boolean);
            }

            function handleStateHover(stateName) {
                if (stateName !== hoveredStateName) {
                    hoveredStateName = stateName;
                    const selectedNames = getSelectedStateNames();
                    map.setFilter('state-hover', ['==', 'name', stateName]);

                    map.setPaintProperty('state-hover', 'fill-color', [
                        'case',
                        ['in', ['get', 'name'], ['literal', selectedNames]],
                        '#FF9800', 
                        '#2196F3'  
                    ]);
                    map.getCanvas().style.cursor = 'pointer';
                }
            }

            function handleStateClick(stateName) {
                const stateObj = allStates.find(s => s.name === stateName);
                if (stateObj) {
                    const stateAbbr = stateObj.abbr;

                    if (selectedStates.has(stateAbbr)) {
                        selectedStates.delete(stateAbbr);
                    } else {
                        selectedStates.add(stateAbbr);
                    }

                    initializeStateCheckboxes();

                    updateMapDisplay();
                }
            }

            map.on('mousemove', 'state-fill', (e) => {
                if (e.features.length > 0) {
                    handleStateHover(e.features[0].properties.name);
                }
            });

            map.on('mouseleave', 'state-fill', () => {
                hoveredStateName = null;
                map.setFilter('state-hover', ['==', 'name', '']);
                map.getCanvas().style.cursor = '';
            });

            map.on('click', 'state-fill', (e) => {

                const target = e.originalEvent.target;
                if (target && (
                    target.closest('.mapboxgl-marker') || 
                    target.closest('.marker-cluster') ||
                    target.closest('.mapboxgl-popup') ||
                    target.closest('.mapboxgl-popup-content')
                )) {
                    return; 
                }
                
                if (e.features.length > 0) {
                    handleStateClick(e.features[0].properties.name);
                }
            });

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

                const target = e.originalEvent.target;
                if (target && (
                    target.closest('.mapboxgl-marker') || 
                    target.closest('.marker-cluster') ||
                    target.closest('.mapboxgl-popup') ||
                    target.closest('.mapboxgl-popup-content')
                )) {
                    return; 
                }
                
                if (e.features.length > 0) {
                    handleStateClick(e.features[0].properties.name);
                }
            });
        });

        let csvData = [];
        let currentMarkers = [];
        let useHPSADataset = true; 
        let hpsaScoreMin = 21;
        let hpsaScoreMax = 25;
        let preloadedData = null;
        let preloadedMarkers = {}; 
        let selectedStates = new Set(); 
        let geocodingCache = new Map(); 
        let newGeocodingResults = []; 
        let filterChristianOnly = false; 
        let filterOutCorrectional = false; 
        let filterOutIndianReservations = false; 
        let hoveredStateName = null; 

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

        selectedStates = new Set(allStates.map(s => s.abbr));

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

        function createCacheKey(row) {
            const address = (row['HPSA Facility Address'] || '').trim();
            const cityState = (row['HPSA Facility City and State'] || '').trim();
            const zipCode = (row['HPSA Facility ZIP Code'] || '').trim();
            const countyState = (row['Proper County Name and State Abbreviation'] || '').trim();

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

        async function loadGeocodingCache() {
            try {
                const response = await fetch('HPSA_DASHBOARD_GEOCODING.csv');
                if (!response.ok) {
                    return;
                }
                
                const csvText = await response.text();
                const lines = csvText.split('\n');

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
                
            } catch (error) {
            }
        }

        function escapeCSVField(field) {
            if (field.includes(',') || field.includes('"') || field.includes('\n')) {
                return `"${field.replace(/"/g, '""')}"`;
            }
            return field;
        }

        async function saveGeocodingCache() {
            if (newGeocodingResults.length === 0) {
                return;
            }

            let csvContent = 'Cache Key,Longitude,Latitude\n';

            const sortedEntries = Array.from(geocodingCache.entries()).sort((a, b) => a[0].localeCompare(b[0]));
            sortedEntries.forEach(([key, coords]) => {
                csvContent += `${escapeCSVField(key)},${coords[0]},${coords[1]}\n`;
            });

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
                    newGeocodingResults = [];
                } else {
                    const error = await response.json();
                    console.error('Error saving geocoding cache:', error);
                }
            } catch (error) {
                console.error('Error saving geocoding cache to server:', error);

                const blob = new Blob([csvContent], { type: 'text/csv' });
                const url = window.URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = 'HPSA_DASHBOARD_GEOCODING.csv';
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                window.URL.revokeObjectURL(url);
            }
        }

        async function geocodeLocation(row) {
            const cacheKey = createCacheKey(row);

            if (cacheKey && geocodingCache.has(cacheKey)) {
                return geocodingCache.get(cacheKey);
            }
            
            const address = row['HPSA Facility Address'] || '';
            const cityState = row['HPSA Facility City and State'] || '';
            const zipCode = row['HPSA Facility ZIP Code'] || '';
            const countyState = row['Proper County Name and State Abbreviation'] || '';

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

            if (query) {
                try {
                    const response = await fetch(
                        `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${mapboxgl.accessToken}&limit=1`
                    );
                    const data = await response.json();
                    
                    if (data.features && data.features.length > 0) {
                        const [lng, lat] = data.features[0].center;
                        const coords = [lng, lat];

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

            if (countyState) {

                const parts = countyState.split(',').map(p => p.trim());
                if (parts.length >= 2) {
                    let county = parts[0];
                    let state = parts[1];

                    county = county.replace(/\s+County\s*$/i, '').trim();

                    if (stateNameToAbbr[state]) {
                        state = stateNameToAbbr[state];
                    }
                    
                    const countyCoords = getCountyCoordinates(county, state);
                    if (countyCoords) {
                        return countyCoords;
                    }
                }
            }

            let state = row.State || '';
            if (state) {

                if (stateNameToAbbr[state]) {
                    state = stateNameToAbbr[state];
                }

                const county = row.County || '';
                if (county) {
                    const countyCoords = getCountyCoordinates(county, state);
                    if (countyCoords) {
                        return countyCoords;
                    }
                }
            }
            
            return null;
        }

        function parseCSV(csvText) {
            const lines = csvText.split('\n');
            if (lines.length === 0) {
                console.error('CSV is empty');
                return [];
            }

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
            
            return data;
        }

        function normalizeCountyName(county) {
            if (!county) return '';

            let normalized = county.trim();
            if (normalized.toLowerCase().endsWith(' county')) {
                normalized = normalized.substring(0, normalized.length - 7).trim();
            }

            normalized = normalized.split(' ').map(word => {
                if (word.length === 0) return word;
                return word[0].toUpperCase() + word.slice(1).toLowerCase();
            }).join(' ');

            if (!normalized.toLowerCase().endsWith(' county')) {
                normalized = normalized + ' County';
            }
            return normalized;
        }

        function getCountyCoordinates(county, state) {
            if (!county || !state) return null;

            const normalizedCounty = normalizeCountyName(county);

            const countyCoords = {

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

                'Lucas County, OH': [-83.5414, 41.6914],
                'Cuyahoga County, OH': [-81.6914, 41.4331],
                'Hamilton County, OH': [-84.5331, 39.1831],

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

                'Greenbrier County, WV': [-80.4331, 37.8581],
                'Tucker County, WV': [-79.5664, 39.1081],
                'Fayette County, WV': [-81.1081, 38.0331],
                'Taylor County, WV': [-80.3081, 39.3331],
                'Pendleton County, WV': [-79.3331, 38.6831],
                'Logan County, WV': [-81.9414, 37.8331],
                'Clay County, WV': [-81.0831, 38.4581],
                'Preston County, WV': [-79.6914, 39.4664],
                'McDowell County, WV': [-81.6581, 37.3831],

                'Not Determined, NC': [-79.0193, 35.7596],
                'Not Determined, VA': [-78.1694, 37.7693]
            };

            const key = `${normalizedCounty}, ${state}`;
            if (countyCoords[key]) {
                return countyCoords[key];
            }

            const originalKey = `${county}, ${state}`;
            if (countyCoords[originalKey]) {
                return countyCoords[originalKey];
            }
            
            return null;
        }

        function initializeStateCheckboxes() {
            const container = document.getElementById('stateSelection');
            if (!container) {
                console.error('State selection container not found');
                return;
            }
            container.innerHTML = '';
            
            
            allStates.forEach(state => {
                const checkbox = document.createElement('div');
                checkbox.className = 'state-checkbox';
                checkbox.innerHTML = `
                    <input type="checkbox" id="state-${state.abbr}" value="${state.abbr}" ${selectedStates.has(state.abbr) ? 'checked' : ''}>
                    <label for="state-${state.abbr}">${state.name} (${state.abbr})</label>
                `;
                container.appendChild(checkbox);

                checkbox.querySelector('input').addEventListener('change', (e) => {
                    if (e.target.checked) {
                        selectedStates.add(state.abbr);
                    } else {
                        selectedStates.delete(state.abbr);
                    }

                    trackEvent('state_selection', { 
                        action: e.target.checked ? 'select' : 'deselect',
                        state: state.abbr,
                        totalSelected: selectedStates.size
                    });
                    updateMapDisplay();
                });
            });
        }

        function isChristianFaithBased(row) {
            const siteName = (useHPSADataset ? row['HPSA Name'] : row['Site Name']) || '';
            const nameLower = siteName.toLowerCase();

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

            return keywords.some(keyword => nameLower.includes(keyword));
        }

        function isCorrectionalFacility(row) {
            const siteName = (useHPSADataset ? row['HPSA Name'] : row['Site Name']) || '';
            const nameLower = siteName.toLowerCase();

            const keywords = [
                'correctional', 'corrections', 'prison', 'jail', 'penitentiary',
                'detention', 'detention center', 'detention facility',
                'incarceration', 'inmate', 'prisoner', 'warden',
                'correctional facility', 'correctional center', 'correctional institution'
            ];

            return keywords.some(keyword => nameLower.includes(keyword));
        }

        function isIndianReservation(row) {
            const siteName = (useHPSADataset ? row['HPSA Name'] : row['Site Name']) || '';
            const nameLower = siteName.toLowerCase();

            const keywords = [
                'tribal', 'tribe', 'indian', 'native american', 'native',
                'reservation', 'reserve', 'indian health', 'tribal health',
                'indian reservation', 'tribal clinic', 'tribal health center',
                'indian health service', 'ihs', 'bureau of indian affairs',
                'first nations', 'indigenous', 'pueblo', 'navajo', 'cherokee',
                'sioux', 'apache', 'choctaw', 'chickasaw', 'creek', 'seminole'
            ];

            return keywords.some(keyword => nameLower.includes(keyword));
        }

        function filterDataForPreload(data) {
            if (useHPSADataset) {

                return data.filter(row => {

                    if (row.Discipline !== 'Primary Care') {
                        return false;
                    }

                    const score = parseFloat(row['HPSA Score']) || 0;
                    if (score < 21 || score > 25) {
                        return false;
                    }

                    let stateAbbr = row.State;
                    if (stateNameToAbbr[stateAbbr]) {
                        stateAbbr = stateNameToAbbr[stateAbbr];
                    }
                    
                    return allStates.some(s => s.abbr === stateAbbr);
                });
            } else {

                return data.filter(row => {

                    if (!allStates.some(s => s.abbr === row.State)) {
                        return false;
                    }

                    const hpsaScore = row['HPSA Score by Discipline'] || '';
                    return hpsaScore.includes('Primary Care: 21') || hpsaScore.includes('Primary Care: 22');
                });
            }
        }

        function filterData(data) {
            if (useHPSADataset) {

                return data.filter(row => {

                    if (row.Discipline !== 'Primary Care') {
                        return false;
                    }

                    const score = parseFloat(row['HPSA Score']) || 0;
                    if (score < hpsaScoreMin || score > hpsaScoreMax) {
                        return false;
                    }

                    let stateAbbr = row.State;
                    if (stateNameToAbbr[stateAbbr]) {
                        stateAbbr = stateNameToAbbr[stateAbbr];
                    }
                    
                    if (!selectedStates.has(stateAbbr)) {
                        return false;
                    }

                    if (filterChristianOnly && !isChristianFaithBased(row)) {
                        return false;
                    }

                    if (filterOutCorrectional && isCorrectionalFacility(row)) {
                        return false;
                    }

                    if (filterOutIndianReservations && isIndianReservation(row)) {
                        return false;
                    }
                    
                    return true;
                });
            } else {

                return data.filter(row => {

                    if (!selectedStates.has(row.State)) {
                        return false;
                    }

                    const hpsaScore = row['HPSA Score by Discipline'] || '';
                    if (!hpsaScore.includes('Primary Care: 21') && !hpsaScore.includes('Primary Care: 22')) {
                        return false;
                    }

                    if (filterChristianOnly && !isChristianFaithBased(row)) {
                        return false;
                    }

                    if (filterOutCorrectional && isCorrectionalFacility(row)) {
                        return false;
                    }

                    if (filterOutIndianReservations && isIndianReservation(row)) {
                        return false;
                    }
                    
                    return true;
                });
            }
        }

        function clearMarkers() {
            currentMarkers.forEach(marker => marker.remove());
            currentMarkers = [];
        }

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

        async function preloadMarkers(data) {
            preloadedMarkers = {};
            const locationGroups = {};
            
            const totalRecords = data.length;
            let processed = 0;
            let geocoded = 0;
            let cacheHits = 0;
            let apiCalls = 0;

            updateProgressBar(0, totalRecords, 'Starting...');

            for (const row of data) {
                let coordinates = null;
                
                if (useHPSADataset) {

                    const cacheKey = createCacheKey(row);
                    const wasCached = cacheKey && geocodingCache.has(cacheKey);
                    
                    coordinates = await geocodeLocation(row);
                    
                    if (coordinates) {
                        geocoded++;

                        if (wasCached) {
                            cacheHits++;
                        } else {
                            apiCalls++;
                        }
                    }
                    
                    if (!coordinates) {
                        processed++;

                        if (processed % 10 === 0 || processed === totalRecords) {
                            const cacheInfo = cacheHits > 0 ? ` (${cacheHits} from cache, ${apiCalls} API calls)` : '';
                            updateProgressBar(processed, totalRecords, `Geocoding...${cacheInfo}`);
                        }
                        continue;
                    }
                } else {

                    coordinates = getCountyCoordinates(row.County, row.State);
                    if (!coordinates) {
                        processed++;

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

                if (processed % 10 === 0 || processed === totalRecords) {
                    if (useHPSADataset) {
                        const cacheInfo = cacheHits > 0 ? ` (${cacheHits} from cache, ${apiCalls} API calls)` : '';
                        updateProgressBar(processed, totalRecords, `Geocoding... (${geocoded} successful)${cacheInfo}`);
                    } else {
                        updateProgressBar(processed, totalRecords, 'Processing...');
                    }
                }
            }

            const totalLocations = Object.keys(locationGroups).length;
            updateProgressBar(totalRecords, totalRecords, `Creating ${totalLocations} markers...`);

            let markersCreated = 0;
            Object.values(locationGroups).forEach((group, index) => {
                const { coordinates, sites, state } = group;
                
                if (!preloadedMarkers[state]) {
                    preloadedMarkers[state] = [];
                }
                
                if (sites.length === 1) {

                    const site = sites[0];
                    const popupContent = createPopupContent(site);
                    
                    const marker = new mapboxgl.Marker({
                        color: '#ff6b6b'
                    })
                    .setLngLat(coordinates)
                    .setPopup(new mapboxgl.Popup().setHTML(popupContent));

                    marker._rowData = site;
                    
                    preloadedMarkers[state].push(marker);
                    markersCreated++;
                } else {

                    const popupContent = createClusterPopupContent(sites, coordinates);
                    
                    const marker = new mapboxgl.Marker({
                        color: '#ff4444',
                        scale: 1.2
                    })
                    .setLngLat(coordinates)
                    .setPopup(new mapboxgl.Popup({ maxWidth: '400px' }).setHTML(popupContent));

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

                    marker._rowData = sites;
                    clusterMarker._rowData = sites;
                    
                    preloadedMarkers[state].push(marker);
                    preloadedMarkers[state].push(clusterMarker);
                    markersCreated++;
                }

                if ((index + 1) % 50 === 0 || (index + 1) === totalLocations) {
                    updateProgressBar(totalRecords, totalRecords, `Creating markers... (${markersCreated} created)`);
                }
            });
            
            updateProgressBar(totalRecords, totalRecords, 'Complete!');

            setTimeout(() => {
                const loadingIndicator = document.getElementById('loadingIndicator');
                if (loadingIndicator) {
                    loadingIndicator.classList.remove('active');
                }
            }, 1000);
        }

        function updateStateBoundaries() {
            if (!map.getSource('states')) {
                return; 
            }

            const stateNameMap = {};
            allStates.forEach(state => {
                stateNameMap[state.abbr] = state.name;
            });
            
            const selectedStateNames = Array.from(selectedStates).map(abbr => stateNameMap[abbr]).filter(Boolean);

            if (map.getLayer('state-fill')) {

                map.setFilter('state-fill', null);

                map.setPaintProperty('state-fill', 'fill-color', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    '#4CAF50', 
                    '#E0E0E0'  
                ]);
                map.setPaintProperty('state-fill', 'fill-opacity', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    0.15, 
                    0.05  
                ]);
            }

            if (map.getLayer('state-boundaries')) {
                map.setPaintProperty('state-boundaries', 'line-color', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    '#4CAF50',  
                    '#666'      
                ]);
                map.setPaintProperty('state-boundaries', 'line-width', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    3,  
                    2   
                ]);
                map.setPaintProperty('state-boundaries', 'line-opacity', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    1.0,  
                    0.9   
                ]);
            }

            if (map.getLayer('state-hover') && hoveredStateName) {
                map.setPaintProperty('state-hover', 'fill-color', [
                    'case',
                    ['in', ['get', 'name'], ['literal', selectedStateNames]],
                    '#FF9800', 
                    '#2196F3'  
                ]);
            }
        }

        function updateMapDisplay() {
            clearMarkers();
            currentMarkers = [];
            
            console.log('updateMapDisplay called');
            console.log('Selected states:', Array.from(selectedStates));
            console.log('Preloaded markers states:', Object.keys(preloadedMarkers));
            console.log('Preloaded markers counts:', Object.keys(preloadedMarkers).map(state => `${state}: ${preloadedMarkers[state].length}`));

            selectedStates.forEach(stateAbbr => {
                if (preloadedMarkers[stateAbbr]) {
                    preloadedMarkers[stateAbbr].forEach(marker => {

                        if (filterChristianOnly) {
                            const rowData = marker._rowData;
                            if (Array.isArray(rowData)) {

                                const hasChristianSite = rowData.some(site => isChristianFaithBased(site));
                                if (!hasChristianSite) {
                                    return; 
                                }
                            } else {

                                if (!isChristianFaithBased(rowData)) {
                                    return; 
                                }
                            }
                        }

                        if (filterOutCorrectional) {
                            const rowData = marker._rowData;
                            if (Array.isArray(rowData)) {

                                const hasCorrectionalSite = rowData.some(site => isCorrectionalFacility(site));
                                if (hasCorrectionalSite) {
                                    return; 
                                }
                            } else {

                                if (isCorrectionalFacility(rowData)) {
                                    return; 
                                }
                            }
                        }

                        if (filterOutIndianReservations) {
                            const rowData = marker._rowData;
                            if (Array.isArray(rowData)) {

                                const hasIndianReservationSite = rowData.some(site => isIndianReservation(site));
                                if (hasIndianReservationSite) {
                                    return; 
                                }
                            } else {

                                if (isIndianReservation(rowData)) {
                                    return; 
                                }
                            }
                        }
                        
                        marker.addTo(map);
                        currentMarkers.push(marker);
                    });
                }
            });

            updateStateBoundaries();
            
            let filterInfo = [];
            if (filterChristianOnly) filterInfo.push('Christian faith-based only');
            if (filterOutCorrectional) filterInfo.push('Excluding correctional facilities');
            if (filterOutIndianReservations) filterInfo.push('Excluding Indian reservations');
        }
        
        function createPopupContent(site) {
            if (useHPSADataset) {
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

        async function preloadData() {
            const fileName = useHPSADataset ? 'HPSA_DASHBOARD_DATASET.csv' : 'Data_Explorer_Dataset.csv';
            const loadingIndicator = document.getElementById('loadingIndicator');
            const progressBar = document.getElementById('progressBar');
            
            try {

                progressBar.style.width = '0%';
                progressBar.textContent = '';
                loadingIndicator.classList.add('active');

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
                updateProgressBar(0, 0, 'Parsing CSV...');
                csvData = parseCSV(csvText);

                if (useHPSADataset && csvData.length > 0) {
                    let latestDate = null;
                    csvData.forEach(row => {
                        const updateDate = row['Last Update Date'];
                        if (updateDate) {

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
                
                const filteredData = filterDataForPreload(csvData);

                preloadedData = filteredData;

                await preloadMarkers(filteredData);

                if (useHPSADataset && newGeocodingResults.length > 0) {
                    updateProgressBar(filteredData.length, filteredData.length, 'Saving geocoding cache...');
                    await saveGeocodingCache();
                }
                
                updateMapDisplay();
                
                trackEvent('data_load_complete', {
                    dataset: useHPSADataset ? 'HPSA' : 'Data Explorer',
                    totalRecords: csvData.length,
                    filteredRecords: filteredData.length,
                    markersCreated: Object.keys(preloadedMarkers).reduce((sum, state) => sum + preloadedMarkers[state].length, 0)
                });
            } catch (error) {
                console.error('Error loading CSV:', error);
                alert(`Error loading data: ${error.message}`);
                loadingIndicator.classList.remove('active');
            }
        }

        function filterByScore() {
            if (!preloadedData || !useHPSADataset) {
                updateMapDisplay();
                return;
            }

            const filteredData = filterData(preloadedData);

            clearMarkers();
            preloadedMarkers = {};

            preloadMarkers(filteredData).then(() => {
                updateMapDisplay();
            });
        }

        const minSlider = document.getElementById('hpsaScoreMinSlider');
        if (minSlider) {
            minSlider.addEventListener('input', (e) => {
            const newMin = parseInt(e.target.value);

            if (newMin > hpsaScoreMax) {
                hpsaScoreMin = hpsaScoreMax;
                document.getElementById('hpsaScoreMinSlider').value = hpsaScoreMax;
            } else {
                hpsaScoreMin = newMin;
            }
            document.getElementById('scoreMinValue').textContent = hpsaScoreMin;
            document.getElementById('minLabel').textContent = hpsaScoreMin;

            trackEvent('score_filter_change', { min: hpsaScoreMin, max: hpsaScoreMax });

            if (preloadedData) {
                filterByScore();
            }
        });
        } else {
            console.error('hpsaScoreMinSlider not found');
        }

        const maxSlider = document.getElementById('hpsaScoreMaxSlider');
        if (maxSlider) {
            maxSlider.addEventListener('input', (e) => {
            const newMax = parseInt(e.target.value);

            if (newMax < hpsaScoreMin) {
                hpsaScoreMax = hpsaScoreMin;
                document.getElementById('hpsaScoreMaxSlider').value = hpsaScoreMin;
            } else {
                hpsaScoreMax = newMax;
            }
            document.getElementById('scoreMaxValue').textContent = hpsaScoreMax;
            document.getElementById('maxLabel').textContent = hpsaScoreMax;

            trackEvent('score_filter_change', { min: hpsaScoreMin, max: hpsaScoreMax });

            if (preloadedData) {
                filterByScore();
            }
        });
        } else {
            console.error('hpsaScoreMaxSlider not found');
        }

        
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

            trackEvent('filter_change', { filter: 'christian', enabled: filterChristianOnly });

            if (preloadedData) {
                updateMapDisplay();
            }
        });
        } else {
            console.error('christianFilterToggle not found');
        }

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

            trackEvent('filter_change', { filter: 'correctional', enabled: filterOutCorrectional });

            if (preloadedData) {
                updateMapDisplay();
            }
        });
        } else {
            console.error('correctionalFilterToggle not found');
        }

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

            trackEvent('filter_change', { filter: 'indian_reservation', enabled: filterOutIndianReservations });

            if (preloadedData) {
                updateMapDisplay();
            }
        });
        } else {
            console.error('indianReservationFilterToggle not found');
        }

        map.addControl(new mapboxgl.NavigationControl());
        
        document.getElementById('hpsaScoreControl').style.display = 'block';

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
        
        setTimeout(() => {
            if (document.getElementById('stateSelection')) {
                initializeStateCheckboxes();
            }
        }, 0);
        
        trackEvent('page_view', { 
            dataset: useHPSADataset ? 'HPSA' : 'Data Explorer',
            initialStates: Array.from(selectedStates)
        });
        
        preloadData();
