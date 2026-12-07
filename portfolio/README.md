# Sai Kiran’s portfolio

This single-page portfolio uses plain HTML, CSS, and JavaScript. Keep these files together when moving or sharing the site.

```text
portfolio/
├── index.html   Page content and navigation
├── styles.css   Layout, themes, and motion preferences
├── script.js    Interactions and the Three.js hero
├── assets/      WebP project illustrations and the static hero
└── README.md    Setup and customization
```

## Open the site

Double-click `index.html` or open it from your browser’s File menu. No installation, web server, or build step is required. To publish the site, upload the contents of `portfolio/` to a static hosting service.

The live 3D scene uses a pinned Three.js release from a CDN, and the preferred font loads from Google Fonts. Offline, the page uses a static hero and system fonts. The static hero also appears when WebGL is unavailable, the device reports limited resources, or reduced motion is enabled.

## Customize the portfolio

- **Content and links.** Edit your name, bio, roles, skills, education, contact details, and social links in `index.html`. Keep section IDs in sync with the matching navigation links.
- **Projects.** Resume AI links to Smart Resume Hub. Replace the two sample projects with your own titles, descriptions, technologies, links, and images. Store images in `assets/`, use relative paths, and provide descriptive alt text. Keep the image dimensions and lazy-loading attributes when you update the cards.
- **Colors.** Change the CSS custom properties near the top of `styles.css` to update the background, text, and accent colors. The light theme overrides these same properties. Check contrast in both themes after making changes.
- **3D hero.** In `script.js`, adjust `sceneSettings` for the geometry and rotation speed, or edit the materials and pointer response. To update the static version, replace `assets/hero-sculpture.webp` and adjust the gradients in the hero block of `styles.css`. The pause control appears when the live scene is running.

## Connect the contact form

The demo form validates the name, email, and message locally and confirms when the entries are ready. Visitors can use the email link to send a message. Follow the submission `TODO` in `script.js` to connect a service such as Formspree or your own API, then show a delivery confirmation only after the service accepts the submission.
