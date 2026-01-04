# Tech.Care Healthcare Dashboard

A single-page responsive healthcare dashboard application that displays patient information for Jessica Taylor, including diagnosis history, vital signs, diagnostic list, and lab results.

## Features

- **Patient Information Display**: Shows detailed patient information including personal details, contact information, and insurance provider
- **Blood Pressure Chart**: Interactive Chart.js line graph displaying systolic and diastolic blood pressure readings over the last 6 months
- **Vital Signs Cards**: Displays respiratory rate, temperature, and heart rate with status indicators
- **Diagnostic List**: Table showing patient diagnoses with descriptions and status
- **Lab Results**: List of available lab test results with download icons
- **Responsive Design**: Adapts to different screen sizes while maintaining design integrity

## Technology Stack

- **HTML5**: Semantic markup for accessibility and SEO
- **CSS3**: Modern styling with flexbox and grid layouts
- **JavaScript (ES6+)**: Fetch API for data retrieval and DOM manipulation
- **Chart.js**: Library for rendering the blood pressure line chart

## API Integration

The application integrates with the Coalition Technologies Patient Data API to fetch:
- Patient basic information
- Blood pressure readings
- Diagnostic records
- Lab results
- Vital signs

The application includes robust error handling and fallback data to ensure functionality even if the API is temporarily unavailable.

## File Structure

```
.
├── index.html      # Main HTML structure
├── styles.css      # All styling and responsive design
├── script.js       # JavaScript for API calls and UI population
└── README.md       # This file
```

## Setup Instructions

1. Extract all files to a directory
2. Open `index.html` in a modern web browser
3. The application will automatically fetch data from the API on page load

## Browser Compatibility

- Chrome (latest)
- Firefox (latest)
- Safari (latest)
- Edge (latest)

## Design Notes

- The design closely matches the provided Adobe XD template
- Color scheme uses teal (#00C9A7) as the primary accent color
- Cards use white backgrounds with 16px border-radius
- Typography follows a clean, modern sans-serif font stack
- Layout uses CSS Grid for the main container and Flexbox for component layouts

## Important Notes

- Only displays data for Jessica Taylor as specified
- No interactive features beyond what's in the template (search, dropdowns, etc. are visual only)
- All source files are included (not minified) for review purposes








