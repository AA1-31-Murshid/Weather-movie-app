if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('Service Worker registered'))
            .catch(err => console.log('Service Worker failed', err));
    });
}
document.addEventListener('DOMContentLoaded', () =>{
    // 1. Declare your API keys here
    const WEATHERAPI_API_KEY = '16e7897060e3469d86232552250410'; // REPLACE WITH YOUR KEY
    const TMDB_API_KEY = 'a5d63bf855811564c516d4303e2b712e'; // REPLACE WITH YOUR CORRECT TMDB KEY HERE!

    // NEW: Netflix Provider ID
    const NETFLIX_PROVIDER_ID = 8; // TMDb ID for Netflix

    // Configuration for how many recommendations to display and cache
    const NUM_DISPLAY_RECOMMENDATIONS = 6;
    const NUM_CACHE_RECOMMENDATIONS = 20; // Fetch more to allow for random "Try Another"

    // 2. Get references to HTML elements
    const locationInput = document.getElementById('locationInput');
    const getWeatherButton = document.getElementById('getWeatherButton');

    const contentTypeMovie = document.getElementById('contentTypeMovie');
    const contentTypeTV = document.getElementById('contentTypeTV');

    const netflixOnlyFilter = document.getElementById('netflixOnlyFilter'); // NEW: Netflix filter checkbox

    const movieLanguageSelect = document.getElementById('movieLanguage');
    const refreshContentButton = document.getElementById('refreshContentButton');
    const loadingOverlay = document.getElementById('loadingOverlay');

    const weatherDisplay = document.getElementById('weatherDisplay');
    const weatherCity = document.getElementById('weatherCity');
    const weatherIconContainer = document.getElementById('weatherIconContainer');
    const weatherDescription = document.getElementById('weatherDescription');
    const weatherTemperature = document.getElementById('weatherTemperature');
    const weatherHumidity = document.getElementById('weatherHumidity');
    const weatherWind = document.getElementById('weatherWind');

    const recommendationsGrid = document.getElementById('recommendationsGrid');

    const errorMessageDisplay = document.getElementById('errorMessage');

    // Modal elements references
    const contentModal = document.getElementById('contentModal');
    const closeModalButton = contentModal.querySelector('.close-modal-button');
    const modalPoster = document.getElementById('modalPoster');
    const modalTitle = document.getElementById('modalTitle');
    const modalReleaseDate = document.getElementById('modalReleaseDate');
    const modalRating = document.getElementById('modalRating');
    const modalGenres = document.getElementById('modalGenres');
    const modalOverview = document.getElementById('modalOverview');
    const modalTMDbLink = document.getElementById('modalTMDbLink');

    // Modal Watch Providers elements references
    const watchProvidersSection = contentModal.querySelector('.watch-providers-section');
    const modalFlatrateProvidersList = contentModal.querySelector('#modalFlatrateProviders .provider-list');
    const modalRentProvidersList = contentModal.querySelector('#modalRentProviders .provider-list');
    const modalBuyProvidersList = contentModal.querySelector('#modalBuyProviders .provider-list');
    const noProvidersMessage = document.getElementById('noProvidersMessage');


    // Preferred Genre dropdown reference
    const preferredGenreSelect = document.getElementById('preferredGenre');

    // Geolocation button reference
    const useCurrentLocationButton = document.getElementById('useCurrentLocationButton');


    // Initially hide elements
    weatherDisplay.style.display = 'none';
    recommendationsGrid.style.display = 'none';
    refreshContentButton.style.display = 'none';
    errorMessageDisplay.style.display = 'none';
    loadingOverlay.style.display = 'none';
    contentModal.style.display = 'none';

    // Global genre maps (populated on load)
    let movieGenreMap = new Map(); // Maps genreName -> genreId
    let tvGenreMap = new Map();    // Maps genreName -> genreId

    // Cache for recommendations
    let currentRecommendationsCache = [];

    // Store the country code for watch providers
    let currentCountryCode = 'US'; // Default to US, will be updated by weather fetch


    // Country to default content language mapping (using full country name from WeatherAPI)
    const countryToLanguageMap = {
        'India': 'hi',
        'United States of America': 'en',
        'United Kingdom': 'en',
        'Canada': 'en',
        'Australia': 'en',
        'France': 'fr',
        'Germany': 'de',
        'Spain': 'es',
        'Italy': 'it',
        'Japan': 'ja',
        'South Korea': 'ko',
        'China': 'zh',
        'Russian Federation': 'ru',
        'Brazil': 'pt',
        'Mexico': 'es',
        'Argentina': 'es',
        'Egypt': 'ar',
        'Saudi Arabia': 'ar',
        'United Arab Emirates': 'ar',
        'Indonesia': 'id',
        'Malaysia': 'ms',
        'Thailand': 'th',
        'Nigeria': 'en',
        'South Africa': 'en',
        'Sweden': 'sv',
        'Norway': 'no',
        'Denmark': 'da',
        'Finland': 'fi',
        'Netherlands': 'nl',
        'Poland': 'pl',
        'Turkey': 'tr',
        'Vietnam': 'vi',
        'Israel': 'he',
        'Greece': 'el',
        'Hungary': 'hu',
        'Czech Republic': 'cs',
        'Slovakia': 'sk',
        'Portugal': 'pt',
        'Belgium': 'nl',
        'Switzerland': 'de',
    };

    // --- Helper to display errors on page ---
    const showPageError = (message) => {
        errorMessageDisplay.textContent = message;
        errorMessageDisplay.style.display = 'block';
        weatherDisplay.style.display = 'none';
        recommendationsGrid.style.display = 'none';
        refreshContentButton.style.display = 'none';
        weatherDisplay.classList.remove('fade-in');
        recommendationsGrid.classList.remove('fade-in');
    };

    const clearPageError = () => {
        errorMessageDisplay.textContent = '';
        errorMessageDisplay.style.display = 'none';
    };

    // --- Handle local storage for last location ---
    const saveLastLocation = (location) => {
        localStorage.setItem('lastLocation', location);
    };

    const loadLastLocation = () => {
        const lastLocation = localStorage.getItem('lastLocation');
        if (lastLocation) {
            locationInput.value = lastLocation;
        }
    };

    // --- Function to populate the preferred genre dropdown ---
    function populatePreferredGenreDropdown() {
        preferredGenreSelect.innerHTML = '<option value="">Any (Weather Driven)</option>';

        const uniqueGenreNames = new Set();
        movieGenreMap.forEach((id, name) => uniqueGenreNames.add(name));
        tvGenreMap.forEach((id, name) => uniqueGenreNames.add(name));

        const sortedGenreNames = Array.from(uniqueGenreNames).sort();

        sortedGenreNames.forEach(genreName => {
            const option = document.createElement('option');
            option.value = genreName;
            option.textContent = genreName;
            preferredGenreSelect.appendChild(option);
        }); // FIX: Added missing closing parenthesis and brace for forEach
    } // FIX: Added missing closing brace for populatePreferredGenreDropdown


    // --- Function to fetch genre lists and populate dropdowns on load ---
    async function fetchTMDbGenreLists() {
        try {
            const movieGenresResponse = await fetch(`https://api.themoviedb.org/3/genre/movie/list?api_key=${TMDB_API_KEY}&language=en-US`);
            if (!movieGenresResponse.ok) throw new Error('Failed to fetch movie genres.');
            const movieGenreData = await movieGenresResponse.json();
            movieGenreMap = new Map(movieGenreData.genres.map(genre => [genre.name, genre.id]));

            const tvGenresResponse = await fetch(`https://api.themoviedb.org/3/genre/tv/list?api_key=${TMDB_API_KEY}&language=en-US`);
            if (!tvGenresResponse.ok) throw new Error('Failed to fetch TV show genres.');
            const tvGenreData = await tvGenresResponse.json();
            tvGenreMap = new Map(tvGenreData.genres.map(genre => [genre.name, genre.id]));

            console.log('TMDb genre lists fetched successfully!');

            populatePreferredGenreDropdown();

        } catch (error) {
            console.error('Error fetching TMDb genre lists:', error);
            showPageError(`Failed to load genre data. Check your TMDb API key and internet connection.`);
        }
    }


    // Load last location and genres on app start
    loadLastLocation();
    fetchTMDbGenreLists();


    // --- Main Fetch and Display Logic (Updated to accept location or coords) ---
    async function fetchAndDisplayAllContent(locationOrCoords = null) {
        let queryLocation;
        let inputDisplayLocation = '';

        if (locationOrCoords && typeof locationOrCoords === 'object' && locationOrCoords.latitude && locationOrCoords.longitude) {
            queryLocation = `${locationOrCoords.latitude},${locationOrCoords.longitude}`;
            inputDisplayLocation = 'Detecting location...';
            locationInput.value = '';
        } else {
            queryLocation = locationInput.value.trim();
            if (!queryLocation) {
                showPageError('Please enter a city name or use current location.');
                return;
            }
            inputDisplayLocation = queryLocation;
        }

        clearPageError();
        weatherDisplay.style.display = 'none';
        recommendationsGrid.style.display = 'none';
        refreshContentButton.style.display = 'none';
        weatherDisplay.classList.remove('fade-in');
        recommendationsGrid.classList.remove('fade-in');

        getWeatherButton.textContent = 'Fetching...';
        getWeatherButton.disabled = true;
        refreshContentButton.disabled = true;
        movieLanguageSelect.disabled = true;
        contentTypeMovie.disabled = true;
        contentTypeTV.disabled = true;
        netflixOnlyFilter.disabled = true;
        preferredGenreSelect.disabled = true;
        useCurrentLocationButton.disabled = true;
        loadingOverlay.style.display = 'flex';


        try {
            const weatherData = await fetchWeather(queryLocation);
            currentCountryCode = (weatherData.location.country_code || 'US').toUpperCase();
            console.log("Detected Country Code for Providers:", currentCountryCode);

            if (locationOrCoords) {
                locationInput.value = `${weatherData.location.name}, ${weatherData.location.country}`;
            } else {
                locationInput.value = inputDisplayLocation;
            }
            displayWeather(weatherData);

            const countryName = weatherData.location.country;
            const defaultLangCode = countryToLanguageMap[countryName] || 'en';
            movieLanguageSelect.value = defaultLangCode;

            saveLastLocation(locationInput.value);

            const weatherCondition = weatherData.current.condition.text.toLowerCase();
            const tempCelsius = weatherData.current.temp_c;
            const contentType = document.querySelector('input[name="contentType"]:checked').value;
            const preferredGenreName = preferredGenreSelect.value;
            const isNetflixOnly = netflixOnlyFilter.checked;

            const contentGenreId = getGenreIdFromWeather(weatherCondition, tempCelsius, contentType, preferredGenreName);
            
            if (contentGenreId) {
                await populateRecommendationsCache(contentGenreId, contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                renderRecommendationsFromCache();
            } else {
                showPageError('Could not determine a specific genre for this weather. Displaying a default recommendation.');
                await populateRecommendationsCache(getGenreIdByName('Comedy', contentType), contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                renderRecommendationsFromCache();
            }

        } catch (error) {
            console.error('Error fetching data:', error);
            showPageError(`Failed to fetch data: ${error.message}. Please check the city name and try again. Also ensure your API keys are correct!`);
        } finally {
            getWeatherButton.textContent = 'Get Weather & Content';
            getWeatherButton.disabled = false;
            refreshContentButton.disabled = false;
            movieLanguageSelect.disabled = false;
            contentTypeMovie.disabled = false;
            contentTypeTV.disabled = false;
            netflixOnlyFilter.disabled = false;
            preferredGenreSelect.disabled = false;
            useCurrentLocationButton.disabled = false;
            loadingOverlay.style.display = 'none';
        }
    }


    // --- Event Listeners ---
    getWeatherButton.addEventListener('click', () => fetchAndDisplayAllContent());

    useCurrentLocationButton.addEventListener('click', () => {
        if (navigator.geolocation) {
            useCurrentLocationButton.textContent = 'Locating...';
            useCurrentLocationButton.disabled = true;
            loadingOverlay.style.display = 'flex';

            navigator.geolocation.getCurrentPosition(
                async (position) => {
                    const coords = {
                        latitude: position.coords.latitude,
                        longitude: position.coords.longitude
                    };
                    await fetchAndDisplayAllContent(coords);
                    useCurrentLocationButton.textContent = 'Use Current Location';
                    useCurrentLocationButton.disabled = false;
                    loadingOverlay.style.display = 'none';
                },
                (error) => {
                    console.error('Geolocation error:', error);
                    showPageError(`Geolocation failed: ${error.message}. Please allow location access or enter a city manually.`);
                    useCurrentLocationButton.textContent = 'Use Current Location';
                    useCurrentLocationButton.disabled = false;
                    loadingOverlay.style.display = 'none';
                },
                { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
            );
        } else {
            showPageError('Geolocation is not supported by your browser.');
        }
    });


    document.querySelectorAll('input[name="contentType"]').forEach(radio => {
        radio.addEventListener('change', async () => {
            if (weatherDisplay.style.display === 'block') {
                const location = locationInput.value.trim();
                clearPageError();
                refreshContentButton.disabled = true;
                getWeatherButton.disabled = true;
                movieLanguageSelect.disabled = true;
                contentTypeMovie.disabled = true;
                contentTypeTV.disabled = true;
                netflixOnlyFilter.disabled = true;
                preferredGenreSelect.disabled = true;
                useCurrentLocationButton.disabled = true;
                loadingOverlay.style.display = 'flex';
                recommendationsGrid.classList.remove('fade-in');


                try {
                    const weatherData = await fetchWeather(location);
                    const weatherCondition = weatherData.current.condition.text.toLowerCase();
                    const tempCelsius = weatherData.current.temp_c;
                    const contentType = document.querySelector('input[name="contentType"]:checked').value;
                    const preferredGenreName = preferredGenreSelect.value;
                    const isNetflixOnly = netflixOnlyFilter.checked;

                    const contentGenreId = getGenreIdFromWeather(weatherCondition, tempCelsius, contentType, preferredGenreName);

                    if (contentGenreId) {
                        await populateRecommendationsCache(contentGenreId, contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                        renderRecommendationsFromCache();
                    } else {
                        showPageError('Could not determine a specific genre for current weather. Displaying a default recommendation in selected language.');
                        await populateRecommendationsCache(getGenreIdByName('Comedy', contentType), contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                        renderRecommendationsFromCache();
                    }
                } catch (error) {
                    console.error('Error fetching content on type change:', error);
                    showPageError(`Failed to get content recommendation for selected type: ${error.message}`);
                } finally {
                    refreshContentButton.disabled = false;
                    getWeatherButton.disabled = false;
                    movieLanguageSelect.disabled = false;
                    contentTypeMovie.disabled = false;
                    contentTypeTV.disabled = false;
                    netflixOnlyFilter.disabled = false;
                    preferredGenreSelect.disabled = false;
                    useCurrentLocationButton.disabled = false;
                    loadingOverlay.style.display = 'none';
                }
            }
        });
    });

    movieLanguageSelect.addEventListener('change', async () => {
        if (weatherDisplay.style.display === 'block') {
            const location = locationInput.value.trim();
            clearPageError();
            refreshContentButton.disabled = true;
            getWeatherButton.disabled = true;
            movieLanguageSelect.disabled = true;
            contentTypeMovie.disabled = true;
            contentTypeTV.disabled = true;
            netflixOnlyFilter.disabled = true;
            preferredGenreSelect.disabled = true;
            useCurrentLocationButton.disabled = true;
            loadingOverlay.style.display = 'flex';
            recommendationsGrid.classList.remove('fade-in');


            try {
                const weatherData = await fetchWeather(location);
                const weatherCondition = weatherData.current.condition.text.toLowerCase();
                const tempCelsius = weatherData.current.temp_c;
                const contentType = document.querySelector('input[name="contentType"]:checked').value;
                const preferredGenreName = preferredGenreSelect.value;
                const isNetflixOnly = netflixOnlyFilter.checked;

                const contentGenreId = getGenreIdFromWeather(weatherCondition, tempCelsius, contentType, preferredGenreName);

                if (contentGenreId) {
                    await populateRecommendationsCache(contentGenreId, contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                    renderRecommendationsFromCache();
                } else {
                    showPageError('Could not determine a specific genre for current weather. Displaying a default recommendation in selected language.');
                    await populateRecommendationsCache(getGenreIdByName('Comedy', contentType), contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                    renderRecommendationsFromCache();
                }
            } catch (error) {
                console.error('Error fetching content on language change:', error);
                showPageError(`Failed to get content recommendation for selected language: ${error.message}`);
                clearWatchProviders();
            } finally {
                refreshContentButton.disabled = false;
                getWeatherButton.disabled = false;
                movieLanguageSelect.disabled = false;
                contentTypeMovie.disabled = false;
                contentTypeTV.disabled = false;
                netflixOnlyFilter.disabled = false;
                preferredGenreSelect.disabled = false;
                useCurrentLocationButton.disabled = false;
                loadingOverlay.style.display = 'none';
            }
        };
    });

    preferredGenreSelect.addEventListener('change', async () => {
        if (weatherDisplay.style.display === 'block') {
            const location = locationInput.value.trim();
            clearPageError();
            refreshContentButton.disabled = true;
            getWeatherButton.disabled = true;
            movieLanguageSelect.disabled = true;
            contentTypeMovie.disabled = true;
            contentTypeTV.disabled = true;
            netflixOnlyFilter.disabled = true;
            preferredGenreSelect.disabled = true;
            useCurrentLocationButton.disabled = true;
            loadingOverlay.style.display = 'flex';
            recommendationsGrid.classList.remove('fade-in');

            try {
                const weatherData = await fetchWeather(location);
                const weatherCondition = weatherData.current.condition.text.toLowerCase();
                const tempCelsius = weatherData.current.temp_c;
                const contentType = document.querySelector('input[name="contentType"]:checked').value;
                const preferredGenreName = preferredGenreSelect.value;
                const isNetflixOnly = netflixOnlyFilter.checked;

                const contentGenreId = getGenreIdFromWeather(weatherCondition, tempCelsius, contentType, preferredGenreName);

                if (contentGenreId) {
                    await populateRecommendationsCache(contentGenreId, contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                    renderRecommendationsFromCache();
                } else {
                    showPageError('Could not determine a specific genre. Displaying a default recommendation.');
                    await populateRecommendationsCache(getGenreIdByName('Comedy', contentType), contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                    renderRecommendationsFromCache();
                }
            } catch (error) {
                console.error('Error fetching content on preferred genre change:', error);
                showPageError(`Failed to get content recommendation for selected genre: ${error.message}`);
                clearWatchProviders();
            } finally {
                refreshContentButton.disabled = false;
                getWeatherButton.disabled = false;
                movieLanguageSelect.disabled = false;
                contentTypeMovie.disabled = false;
                contentTypeTV.disabled = false;
                netflixOnlyFilter.disabled = false;
                preferredGenreSelect.disabled = false;
                useCurrentLocationButton.disabled = false;
                loadingOverlay.style.display = 'none';
            }
        }
    });

    netflixOnlyFilter.addEventListener('change', async () => {
        if (weatherDisplay.style.display === 'block') {
            const location = locationInput.value.trim();
            clearPageError();
            refreshContentButton.disabled = true;
            getWeatherButton.disabled = true;
            movieLanguageSelect.disabled = true;
            contentTypeMovie.disabled = true;
            contentTypeTV.disabled = true;
            netflixOnlyFilter.disabled = true;
            preferredGenreSelect.disabled = true;
            useCurrentLocationButton.disabled = true;
            loadingOverlay.style.display = 'flex';
            recommendationsGrid.classList.remove('fade-in');

            try {
                const weatherData = await fetchWeather(location);
                const weatherCondition = weatherData.current.condition.text.toLowerCase();
                const tempCelsius = weatherData.current.temp_c;
                const contentType = document.querySelector('input[name="contentType"]:checked').value;
                const preferredGenreName = preferredGenreSelect.value;
                const isNetflixOnly = netflixOnlyFilter.checked;

                const contentGenreId = getGenreIdFromWeather(weatherCondition, tempCelsius, contentType, preferredGenreName);

                if (contentGenreId) {
                    await populateRecommendationsCache(contentGenreId, contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                    renderRecommendationsFromCache();
                } else {
                    showPageError('Could not determine a specific genre. Displaying a default recommendation.');
                    await populateRecommendationsCache(getGenreIdByName('Comedy', contentType), contentType, movieLanguageSelect.value, currentCountryCode, isNetflixOnly);
                    renderRecommendationsFromCache();
                }
            } catch (error) {
                console.error('Error fetching content on Netflix filter change:', error);
                showPageError(`Failed to get content recommendation with Netflix filter: ${error.message}`);
                clearWatchProviders();
            } finally {
                refreshContentButton.disabled = false;
                getWeatherButton.disabled = false;
                movieLanguageSelect.disabled = false;
                contentTypeMovie.disabled = false;
                contentTypeTV.disabled = false;
                netflixOnlyFilter.disabled = false;
                preferredGenreSelect.disabled = false;
                useCurrentLocationButton.disabled = false;
                loadingOverlay.style.display = 'none';
            }
        }
    });


    refreshContentButton.addEventListener('click', async () => {
        if (currentRecommendationsCache.length > 0) {
            clearPageError();
            recommendationsGrid.classList.remove('fade-in');
            renderRecommendationsFromCache();
            clearWatchProviders();
        } else {
            showPageError('No cached recommendations. Please perform a new search!');
        }
    });

    closeModalButton.addEventListener('click', () => {
        contentModal.style.display = 'none';
        document.body.style.overflow = 'auto';
        clearWatchProviders();
    });

    contentModal.addEventListener('click', (event) => {
        if (event.target === contentModal) {
            contentModal.style.display = 'none';
            document.body.style.overflow = 'auto';
            clearWatchProviders();
        }
    });

    // --- API CALLS ---
    async function fetchWeather(query) {
        let weatherUrl;
        if (typeof query === 'string') {
            weatherUrl = `https://api.weatherapi.com/v1/current.json?key=${WEATHERAPI_API_KEY}&q=${query}`;
        } else if (typeof query === 'object' && query.latitude && query.longitude) {
            weatherUrl = `https://api.weatherapi.com/v1/current.json?key=${WEATHERAPI_API_KEY}&q=${query.latitude},${query.longitude}`;
        } else {
            throw new Error('Invalid query for weather fetch.');
        }

        const response = await fetch(weatherUrl);
        if (!response.ok) {
            const errorData = await response.json();
            throw new Error(`Weather data not found for "${query}": ${errorData.error.message}`);
        }
        return await response.json();
    }

    async function fetchWatchProviders(contentId, contentType, countryCode) {
        const typePath = contentType === 'movie' ? 'movie' : 'tv';
        if (!countryCode || countryCode === 'N/A') {
            console.warn(`Cannot fetch watch providers: Invalid country code "${countryCode}".`);
            return null;
        }
        const providersUrl = `https://api.themoviedb.org/3/${typePath}/${contentId}/watch/providers?api_key=${TMDB_API_KEY}`;
        const response = await fetch(providersUrl);
        if (!response.ok) {
            console.warn(`Failed to fetch watch providers for ${contentType} ID ${contentId} in ${countryCode}.`);
            return null;
        }
        const data = await response.json();
        return data.results && data.results[countryCode] ? data.results[countryCode] : null;
    }


    async function populateRecommendationsCache(genreId, contentType, languageCode, countryCode, isNetflixOnly) {
        const typePath = contentType === 'movie' ? 'movie' : 'tv';
        currentRecommendationsCache = [];

        let discoverUrl = `https://api.themoviedb.org/3/discover/${typePath}?api_key=${TMDB_API_KEY}&sort_by=popularity.desc&include_adult=false&include_video=false&page=1&with_genres=${genreId}`;

        if (isNetflixOnly && countryCode !== 'N/A') {
            discoverUrl += `&with_watch_providers=${NETFLIX_PROVIDER_ID}&watch_region=${countryCode}`;
        }


        if (languageCode) {
            discoverUrl += `&with_original_language=${languageCode}&language=${languageCode}`;
        } else {
            discoverUrl += `&language=en-US`;
        }

        let response = await fetch(discoverUrl);
        let data = await response.json();

        if (!data.results || data.results.length === 0) {
            console.warn(`No content found for genre ${genreId} with original language ${languageCode}. Trying localized titles.`);
            discoverUrl = `https://api.themoviedb.org/3/discover/${typePath}?api_key=${TMDB_API_KEY}&sort_by=popularity.desc&include_adult=false&include_video=false&page=1&with_genres=${genreId}&language=${languageCode}`;
            if (isNetflixOnly && countryCode !== 'N/A') {
                discoverUrl += `&with_watch_providers=${NETFLIX_PROVIDER_ID}&watch_region=${countryCode}`;
            }
            response = await fetch(discoverUrl);
            data = await response.json();
        }

        if (!data.results || data.results.length === 0) {
            if (languageCode !== 'en') {
                console.warn(`No content found for genre ${genreId} for language ${languageCode}. Trying general English fallback.`);
                discoverUrl = `https://api.themoviedb.org/3/discover/${typePath}?api_key=${TMDB_API_KEY}&language=en-US&sort_by=popularity.desc&include_adult=false&include_video=false&page=1&with_genres=${genreId}`;
                if (isNetflixOnly && countryCode !== 'N/A') {
                    discoverUrl += `&with_watch_providers=${NETFLIX_PROVIDER_ID}&watch_region=${countryCode}`;
                }
                response = await fetch(discoverUrl);
                data = await response.json();
            }
        }
        
        if (data.results && data.results.length > 0) {
            const contentPromises = data.results.slice(0, NUM_CACHE_RECOMMENDATIONS).map(async (content) => {
                const detailsUrl = `https://api.themoviedb.org/3/${typePath}/${content.id}?api_key=${TMDB_API_KEY}&append_to_response=credits&language=${languageCode}`;
                const detailsResponse = await fetch(detailsUrl);
                let fullContentDetails = content;

                if (detailsResponse.ok) {
                    fullContentDetails = await detailsResponse.json();
                } else {
                    console.warn(`Could not fetch full details for ${contentType} ID ${content.id}. Using limited data.`);
                }

                const englishOverviewUrl = `https://api.themoviedb.org/3/${typePath}/${content.id}?api_key=${TMDB_API_KEY}&language=en-US`;
                const englishOverviewResponse = await fetch(englishOverviewUrl);
                if (englishOverviewResponse.ok) {
                    const englishDetails = await englishOverviewResponse.json();
                    fullContentDetails.overview = englishDetails.overview || fullContentDetails.overview;
                } else {
                    console.warn(`Could not fetch English overview for ${contentType} ID ${content.id}. Using original overview.`);
                }
                
                fullContentDetails.watch_providers = await fetchWatchProviders(content.id, contentType, countryCode);

                return fullContentDetails;
            });

            let fetchedContent = await Promise.all(contentPromises);

            if (isNetflixOnly) {
                fetchedContent = fetchedContent.filter(content => {
                    const providers = content.watch_providers;
                    return providers && providers.flatrate && providers.flatrate.some(p => p.provider_id === NETFLIX_PROVIDER_ID);
                });
            }
            
            currentRecommendationsCache = fetchedContent;

            if (currentRecommendationsCache.length === 0) {
                 throw new Error(`No ${isNetflixOnly ? 'Netflix ' : ''}${typePath} found for this genre or selected language (${languageCode}).`);
            }
        } else {
            throw new Error(`No ${typePath} found for this genre or selected language (${languageCode}).`);
        }
    }


    // Helper function to get genre ID by name for the given content type
    function getGenreIdByName(genreName, contentType) {
        if (contentType === 'movie') {
            return movieGenreMap.get(genreName);
        } else if (contentType === 'tv') {
            return tvGenreMap.get(genreName);
        }
        return null;
    }

    const getGenreIdFromWeather = (weatherCondition, temperatureCelsius, contentType, preferredGenreName) => {
        let genreId;
        
        if (preferredGenreName && preferredGenreName !== "") {
            genreId = getGenreIdByName(preferredGenreName, contentType);
            if (genreId) {
                console.log(`User preferred genre "${preferredGenreName}" selected.`);
                return genreId;
            } else {
                console.warn(`User preferred genre "${preferredGenreName}" not found for ${contentType}. Falling back to weather-driven.`);
            }
        }

        let weatherDrivenGenreName;
        
        const cold = 5;
        const cool = 15;
        const mild = 22;
        const hot = 28;

        if (weatherCondition.includes('rain') || weatherCondition.includes('drizzle') || weatherCondition.includes('thunder')) {
            if (temperatureCelsius < cool) {
                weatherDrivenGenreName = 'Thriller';
            } else {
                weatherDrivenGenreName = 'Drama';
            }
        } else if (weatherCondition.includes('snow') || temperatureCelsius < cold) {
            weatherDrivenGenreName = 'Family';
            if (contentType === 'tv') {
                weatherDrivenGenreName = 'Animation';
            }
        } else if (weatherCondition.includes('clear') || weatherCondition.includes('sunny')) {
            if (temperatureCelsius >= hot) {
                weatherDrivenGenreName = 'Action';
            } else if (temperatureCelsius >= mild) {
                weatherDrivenGenreName = 'Adventure';
            } else {
                weatherDrivenGenreName = 'Comedy';
            }
        } else if (weatherCondition.includes('partly cloudy') || weatherCondition.includes('cloudy') || weatherCondition.includes('overcast')) {
            if (temperatureCelsius < cold) {
                weatherDrivenGenreName = 'Mystery';
            } else if (temperatureCelsius < mild) {
                weatherDrivenGenreName = 'Documentary';
            } else {
                weatherDrivenGenreName = 'Romance';
            }
        } else if (weatherCondition.includes('mist') || weatherCondition.includes('haze') || weatherCondition.includes('fog')) {
            weatherDrivenGenreName = 'Thriller';
        } else {
            console.log(`Unhandled weather condition "${weatherCondition}".`);
            weatherDrivenGenreName = 'Comedy';
        }

        genreId = getGenreIdByName(weatherDrivenGenreName, contentType);

        if (!genreId) {
            console.warn(`Weather-driven genre "${weatherDrivenGenreName}" not found for ${contentType}. Falling back to 'Comedy'.`);
            genreId = getGenreIdByName('Comedy', contentType);
        }
        
        if (!genreId) {
            console.error(`Emergency fallback: 'Comedy' genre not found for ${contentType}.`);
            genreId = contentType === 'movie' ? 35 : 35;
        }

        return genreId;
    };

    // --- DISPLAY FUNCTIONS ---

    function displayWeather(data) {
        weatherCity.textContent = `${data.location.name}, ${data.location.country}`;
        weatherDescription.textContent = `Conditions: ${data.current.condition.text}`;
        weatherTemperature.textContent = `Temperature: ${data.current.temp_c.toFixed(1)}°C`;
        weatherHumidity.textContent = `Humidity: ${data.current.humidity}%`;
        weatherWind.textContent = `Wind Speed: ${data.current.wind_kph} kph`;
        
        let iconUrl = data.current.condition.icon;
        if (iconUrl.startsWith('//')) {
            iconUrl = `https:${iconUrl}`;
        }
        weatherIconContainer.innerHTML = `<img src="${iconUrl}" alt="${data.current.condition.text}">`;

        weatherDisplay.style.display = 'block';
        weatherDisplay.classList.add('fade-in');
    }

    function renderRecommendationsFromCache() {
        if (currentRecommendationsCache.length === 0) {
            const isNetflixOnly = netflixOnlyFilter.checked;
            showPageError(`No ${isNetflixOnly ? 'Netflix ' : ''}content available for your current selections. Try different filters or a broader search.`);
            return;
        }

        recommendationsGrid.innerHTML = '';
        const contentType = document.querySelector('input[name="contentType"]:checked').value;
        const typePath = contentType === 'movie' ? 'movie' : 'tv';
        const genreMapForDisplay = contentType === 'movie' ? movieGenreMap : tvGenreMap;

        const shuffledCache = [...currentRecommendationsCache].sort(() => 0.5 - Math.random());
        const itemsToDisplay = shuffledCache.slice(0, NUM_DISPLAY_RECOMMENDATIONS);

        itemsToDisplay.forEach(content => {
            const contentCard = document.createElement('div');
            contentCard.classList.add('content-card');
            
            contentCard.addEventListener('click', () => openContentModal(content, contentType));

            const posterImg = document.createElement('img');
            posterImg.src = content.poster_path ? `https://image.tmdb.org/t/p/w300${content.poster_path}` : 'https://via.placeholder.com/180x270?text=No+Poster';
            posterImg.alt = `${contentType === 'movie' ? content.title : content.name} Poster`;
            contentCard.appendChild(posterImg);

            const titleElement = document.createElement('h3');
            titleElement.textContent = contentType === 'movie' ? content.title : content.name;
            contentCard.appendChild(titleElement);

            const genreNames = (content.genre_ids || [])
                .map(id => {
                    for (let [name, genreId] of genreMapForDisplay.entries()) {
                        if (genreId === id) return name;
                    }
                    return null;
                })
                .filter(name => name)
                .join(', ');
            const genreElement = document.createElement('p');
            genreElement.classList.add('genre');
            genreElement.textContent = `Genre: ${genreNames || 'N/A'}`;
            contentCard.appendChild(genreElement);

            recommendationsGrid.appendChild(contentCard);
        });

        recommendationsGrid.style.display = 'grid';
        recommendationsGrid.classList.add('fade-in');
        refreshContentButton.style.display = 'inline-block';
    }

    function openContentModal(content, contentType) {
        const typePath = contentType === 'movie' ? 'movie' : 'tv';
        const genreMapForDisplay = contentType === 'movie' ? movieGenreMap : tvGenreMap;

        modalPoster.src = content.poster_path ? `https://image.tmdb.org/t/p/w300${content.poster_path}` : 'https://via.placeholder.com/300x450?text=No+Poster';
        modalPoster.alt = `${contentType === 'movie' ? content.title : content.name} Poster`;
        modalTitle.textContent = contentType === 'movie' ? content.title : content.name;

        modalOverview.textContent = content.overview || 'No overview available.';

        const date = contentType === 'movie' ? content.release_date : content.first_air_date;
        modalReleaseDate.textContent = date ? `Release Date: ${date}` : 'Release Date: N/A';

        const rating = content.vote_average;
        const voteCount = content.vote_count;
        modalRating.textContent = rating && voteCount ? `Rating: ${rating.toFixed(1)}/10 (${voteCount} votes)` : 'Rating: N/A';

        const genreNames = (content.genre_ids || [])
            .map(id => {
                for (let [name, genreId] of genreMapForDisplay.entries()) {
                    if (genreId === id) return name;
                }
                return null;
            })
            .filter(name => name)
            .join(', ');
        modalGenres.textContent = `Genres: ${genreNames || 'N/A'}`;

        modalTMDbLink.href = `https://www.themoviedb.org/${typePath}/${content.id}`;

        displayWatchProviders(content.watch_providers);

        contentModal.style.display = 'flex';
        document.body.style.overflow = 'hidden';
    }

    function displayWatchProviders(providers) {
        modalFlatrateProvidersList.innerHTML = '';
        modalRentProvidersList.innerHTML = '';
        modalBuyProvidersList.innerHTML = '';
        watchProvidersSection.style.display = 'none';
        noProvidersMessage.style.display = 'none';

        let hasProviders = false;

        if (providers) {
            if (providers.flatrate && providers.flatrate.length > 0) {
                providers.flatrate.forEach(provider => {
                    const imgLink = createProviderLogoLink(provider);
                    modalFlatrateProvidersList.appendChild(imgLink);
                });
                hasProviders = true;
            } else {
                modalFlatrateProvidersList.innerHTML = '<p class="no-providers-message">None</p>';
            }

            if (providers.rent && providers.rent.length > 0) {
                providers.rent.forEach(provider => {
                    const imgLink = createProviderLogoLink(provider);
                    modalRentProvidersList.appendChild(imgLink);
                });
                hasProviders = true;
            } else {
                modalRentProvidersList.innerHTML = '<p class="no-providers-message">None</p>';
            }

            if (providers.buy && providers.buy.length > 0) {
                providers.buy.forEach(provider => {
                    const imgLink = createProviderLogoLink(provider);
                    modalBuyProvidersList.appendChild(imgLink);
                });
                hasProviders = true;
            } else {
                modalBuyProvidersList.innerHTML = '<p class="no-providers-message">None</p>';
            }
        }

        if (hasProviders) {
            watchProvidersSection.style.display = 'block';
        } else {
            watchProvidersSection.style.display = 'block';
            modalFlatrateProvidersList.innerHTML = '';
            modalRentProvidersList.innerHTML = '';
            modalBuyProvidersList.innerHTML = '';
            noProvidersMessage.style.display = 'block';
        }
    }

    function createProviderLogoLink(provider) {
        const link = document.createElement('a');
        link.href = provider.link;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';

        const img = document.createElement('img');
        img.src = `https://image.tmdb.org/t/p/original${provider.logo_path}`;
        img.alt = provider.provider_name;
        img.title = provider.provider_name;

        link.appendChild(img);
        return link;
    }

    function clearWatchProviders() {
        modalFlatrateProvidersList.innerHTML = '';
        modalRentProvidersList.innerHTML = '';
        modalBuyProvidersList.innerHTML = '';
        watchProvidersSection.style.display = 'none';
        noProvidersMessage.style.display = 'none';
    }
}); // This is the corrected closing for DOMContentLoaded