export const CITIES = `Karachi|24.86|67.01|Asia/Karachi
Lahore|31.55|74.34|Asia/Karachi
Islamabad|33.69|73.06|Asia/Karachi
Amsterdam|52.37|4.90|Europe/Amsterdam
Athens|37.98|23.73|Europe/Athens
Auckland|-36.85|174.76|Pacific/Auckland
Bangkok|13.76|100.50|Asia/Bangkok
Beijing|39.90|116.41|Asia/Shanghai
Bengaluru|12.97|77.59|Asia/Kolkata
Berlin|52.52|13.40|Europe/Berlin
Bogotá|4.71|-74.07|America/Bogota
Buenos Aires|-34.60|-58.38|America/Argentina/Buenos_Aires
Cairo|30.04|31.24|Africa/Cairo
Cape Town|-33.92|18.42|Africa/Johannesburg
Chicago|41.88|-87.63|America/Chicago
Colombo|6.93|79.86|Asia/Colombo
Delhi|28.61|77.21|Asia/Kolkata
Denver|39.74|-104.99|America/Denver
Dhaka|23.81|90.41|Asia/Dhaka
Dubai|25.20|55.27|Asia/Dubai
Helsinki|60.17|24.94|Europe/Helsinki
Honolulu|21.31|-157.86|Pacific/Honolulu
Istanbul|41.01|28.98|Europe/Istanbul
Jakarta|-6.21|106.85|Asia/Jakarta
Lagos|6.52|3.38|Africa/Lagos
Lima|-12.05|-77.04|America/Lima
Lisbon|38.72|-9.14|Europe/Lisbon
London|51.51|-0.13|Europe/London
Los Angeles|34.05|-118.24|America/Los_Angeles
Madrid|40.42|-3.70|Europe/Madrid
Manila|14.60|120.98|Asia/Manila
Melbourne|-37.81|144.96|Australia/Melbourne
Mexico City|19.43|-99.13|America/Mexico_City
Mumbai|19.08|72.88|Asia/Kolkata
Nairobi|-1.29|36.82|Africa/Nairobi
New York|40.71|-74.01|America/New_York
Oslo|59.91|10.75|Europe/Oslo
Paris|48.86|2.35|Europe/Paris
Riyadh|24.71|46.68|Asia/Riyadh
Rome|41.90|12.50|Europe/Rome
San Francisco|37.77|-122.42|America/Los_Angeles
São Paulo|-23.55|-46.63|America/Sao_Paulo
Seoul|37.57|126.98|Asia/Seoul
Singapore|1.35|103.82|Asia/Singapore
Stockholm|59.33|18.07|Europe/Stockholm
Sydney|-33.87|151.21|Australia/Sydney
Tehran|35.69|51.39|Asia/Tehran
Tokyo|35.68|139.69|Asia/Tokyo
Toronto|43.65|-79.38|America/Toronto
Vancouver|49.28|-123.12|America/Vancouver`.split('\n').map((l) => {
  const [name, lat, lon, tz] = l.split('|');
  return { name, lat: +lat, lon: +lon, tz };
});
