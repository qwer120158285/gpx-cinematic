# Elevation evidence

The bundled terrain samples were retrieved from the Open-Meteo Elevation API for the exact GPX coordinates, in original order. The API identifies Copernicus DEM GLO-90 as its source. The refresh script records coordinates, source and retrieval time. Imported tracks receive no terrain comparison unless their coordinates match the bundled sample exactly.

- [Open-Meteo elevation documentation](https://open-meteo.com/en/docs/elevation-api)
- [Copernicus DEM specifications and license](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM)
- [Guangzhou municipal bridge announcement](https://www.eguangzhou.gov.cn/gznewsphotos/content/post_28946.html)
- [Haixin Bridge engineering paper](https://doi.org/10.1080/10168664.2022.2125200)

Copernicus identifies EGM2008 as the source vertical reference. API processing and the GPX vertical reference have not been independently verified. The 10 m difference threshold is a screening heuristic. Small differences cannot establish agreement. The sample was cleaned and scaled by its creator. GLO-90 cells are approximately 90 m and can mix water, structures and ground. They cannot establish deck height.

Haixin Bridge is a representative pedestrian bridge linking Ersha Island Art Park and Canton Tower. The published total length is 488 m and main arch span is 198 m. Neither number is a deck elevation. The GPX has not been matched to this bridge, and deck elevation, clearance, and the elevation datum remain unknown. A surveyed longitudinal deck profile and verified route alignment are needed to validate a crossing. Do not infer deck height from the arch or terrain.

The chart uses original GPX points and straight-line cumulative horizontal distances. Grade is elevation change divided by horizontal distance. Ascent sums positive changes within connected track segments. No resampling or smoothing is applied, so noise and sparse gaps affect the result. This is not official race ascent. A validated result needs a documented smoothing and sampling procedure, aligned terrain and deck evidence.

When adapting Copernicus GLO-90 data, the provider specifies this notice

produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved

Review Open-Meteo terms for intended commercial use before refreshing or redistributing.
