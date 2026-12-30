=== DealState ===
Contributors: dealstate
Requires at least: 6.2
Tested up to: 6.8
Requires PHP: 8.0
Stable tag: 1.0.0
License: GPLv2 or later
License URI: https://www.gnu.org/licenses/gpl-2.0.html
Tags: rtl-language-support, custom-colors, custom-logo, translation-ready

Real estate theme for developers and agents: ten designs in English and Arabic, connected to the ERP through the livix-saas plugin.

== Description ==

DealState turns a WordPress site into a real estate site for a developer or an agent. It has ten designs
(five for developers, five for agents), every page in English and Arabic (right to left), and the same pages,
forms and listing search as the DealState static sites.

* Properties and projects are edited in WordPress (both languages side by side) and reach the ERP through
  the livix-saas plugin. Leads from every form become a contact and a deal in the plugin.
* Pages can be edited section by section in the free Elementor plugin; the site works without it.
* Listing search, filters and sort work without JavaScript.
* Agent and developer accounts get their own public profile pages.
* A demo importer fills a fresh site with any design's demo content and removes it again.
* Fonts, scripts and images ship inside the theme: nothing is loaded from other sites.

The theme needs the livix-saas plugin, activated and linked to the ERP. It registers its own content types
(properties, projects, pages per design) and the agent and developer roles, so it is meant for sites set up
by DealState, not for the WordPress.org theme directory.

== Installation ==

1. In Appearance > Themes > Add New > Upload Theme, upload dealstate-theme.zip and activate it.
2. Install and activate the livix-saas plugin, then link the site to the ERP from its "Link this site" screen.
3. Optional: in Appearance > Import a demo, pick a design and import its demo content.
4. Set the site's name, contact details, colours and fonts in Appearance > Customize.

== Frequently Asked Questions ==

= Does the theme store the ERP key? =

No. The ERP connection, and its key, belong to the livix-saas plugin.

= Can I use it without Elementor? =

Yes. Elementor is only needed to edit a page's sections; the pages render without it.

== Changelog ==

= 1.0.0 - 2026-12-20 =
* First release: ten designs in English and Arabic, properties and projects with ERP sync, leads into the
  plugin, Elementor editing, demo importer, listing search, agent and developer profiles.
* Security review (WordPress Coding Standards security sniffs, every form and AJAX action checked for its nonce
  and capability), accessibility checks (WCAG 2.1 AA with axe) and tests on PHP 8.0 to 8.3.

== Copyright ==

DealState WordPress Theme, Copyright 2026 DealState.
DealState is distributed under the terms of the GNU GPL version 2 or later.

This program is free software: you can redistribute it and/or modify it under the terms of the GNU General
Public License as published by the Free Software Foundation, either version 2 of the License, or (at your
option) any later version. This program is distributed in the hope that it will be useful, but WITHOUT ANY
WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU General Public License for more details.

== Credits ==

* mustache.php, Copyright 2010-2026 Justin Hileman, MIT License, https://github.com/bobthecow/mustache.php
* Fonts, each under the SIL Open Font License 1.1 (https://openfontlicense.org), packaged by Fontsource
  (https://fontsource.org): Inter, Playfair Display, Noto Kufi Arabic, IBM Plex Sans Arabic, Fraunces, DM Sans,
  Space Grotesk, Manrope, Cormorant Garamond, Tajawal, Amiri, Almarai, El Messiri, Reem Kufi and Cairo.
* Demo illustrations, plans and brochures, the icons and assets/profile.svg are original works made for this
  theme and are distributed under the theme's licence (GPLv2 or later).
* The demo photographs of every design with a demo/media/unsplash-credits.json (dist/designs/<design>/demo/media/*.jpg)
  are from Unsplash (https://unsplash.com), under the Unsplash License (https://unsplash.com/license), not the GPL.
  Each file's photographer and source are listed in that design's unsplash-credits.json. They are
  demo content: a site replaces them with its own photos.
* screenshot.jpg shows the theme's own dev-skyline design with its demo content.
