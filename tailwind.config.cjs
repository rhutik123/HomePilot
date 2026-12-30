module.exports = {
 content:["./templates/**/*.html","./static/home.js"],
            darkMode: 'class',
            theme: {
                extend: {
                    fontFamily: {
                        sans: ['"Plus Jakarta Sans"', 'Inter', 'system-ui', '-apple-system', 'sans-serif'],
                        mono: ['"JetBrains Mono"', 'Menlo', 'monospace'],
                    },
                    colors: {
                        brand: {
                            50: '#EEF2FF',
                            100: '#E0E7FF',
                            200: '#C7D2FE',
                            300: '#A5B4FC',
                            400: '#818CF8',
                            500: '#6366F1',
                            600: '#4F46E5',
                            700: '#4338CA',
                            800: '#3730A3',
                            900: '#312E81',
                            950: '#1E1B4B',
                        },
                        hp: {
                            dark: '#0B0F19',
                            darker: '#070A10',
                            cardDark: '#121927',
                            cardBorderDark: '#1E293B',
                            hoverDark: '#1A2333',
                            subtleDark: '#2D3748',
                            textDark: '#F8FAFC',
                            mutedDark: '#94A3B8',
                        }
                    }
                }
            }
        }