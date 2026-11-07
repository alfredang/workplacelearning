---
name: tia-frontend-design-site
description: This site's own design system for Tertiary Workplace Learning, a static LEA/NACE enterprise site — deep green and teal, coral CTA, compact and conversion-led. Load with the user-level tia-frontend-design skill.
---

# Tertiary Workplace Learning — Site Design System

**Load the user-level `tia-frontend-design` skill as well.** It owns the group's rules: no dead space or gaps, no chips, no template layouts, an animated hero, generated images and a lighter theme by default. This file records how they apply on this site and wins on theme and look.

The site is a single-page static HTML, CSS and JavaScript website for Singapore enterprise teams exploring LEA/NACE workplace learning, AI transformation, job redesign and grant fit.

## Design position

The site should feel like a practical Singapore enterprise consultancy page: calm, credible, and conversion-oriented. It should not look like a generic SaaS landing page, a decorative marketing brochure, or a course catalog. The visual language should suggest structured facilitation, project scoping, and grant-readiness rather than hype.

## Current visual system

- Palette: keep the deep green/teal base (`#0b3d3b`, `#0f5f55`), off-white paper (`#fbfcf9`), muted text (`#5d6d6b`), gold accent (`#d99a29`), coral CTA (`#d95d39`), and cyan highlight (`#6de6ef`) unless there is a strong reason to change the entire site direction.
- Typography: keep the current Arial/Helvetica stack unless the user explicitly asks for a broader typography refresh. Improve hierarchy with weight, scale, line-height, and spacing before adding font dependencies.
- Shape language: use restrained 7-8px radii for cards and panels. Avoid nested cards, excessive shadows, decorative blobs, purple gradients, beige editorial styling, and oversized ornamental layouts.
- Buttons and controls: keep CTAs clear and direct. Use icon buttons for recognizable social or tool actions, with accessible labels.

## Layout rules for this site

- The first screen is the actual service proposition, not a generic hero or landing-page preamble.
- Keep sections close together. The user has repeatedly asked to reduce dead space and gaps.
- Process/timeline visuals must look intentional and not broken; avoid connector lines that appear to run behind or through unrelated cards.
- Testimonials should carry trust and related proof. Project portfolio belongs near testimonials, not in the footer.
- Footer should be compact: brand summary, social icons, two-column website navigation, contact block, and powered-by attribution only.
- The WhatsApp widget must stay visible, glow strongly, and become a circular button on mobile. Footer and bottom sections need enough padding so the fixed WhatsApp button does not cover content.

## Content and conversion rules

- Preserve the form flow to the n8n webhook and the post-submit thank-you message/balloon effect.
- Email destination should remain `angch@tertiaryinfotech.com` unless explicitly changed by the user.
- Keep lead magnets visible and practical: grant-fit checklist, AI/job redesign map, LEA/NACE eligibility snapshot.
- Keep the contact identity consistent with Tertiary Infotech Academy:
  - Address: `12 Woodlands Square #07-85/86/87 Woods Square Tower 1, Singapore 737715`
  - Email: `enquiry@tertiaryinfotech.com`
  - Phone: `+65 6100 0613`
  - WhatsApp: `+65 8866 6375`

## Implementation constraints

- This project should remain pure static HTML/CSS/JavaScript. Do not add Node modules, build steps, frontend frameworks, or CSS frameworks unless the user explicitly changes the technical direction.
- Use inline SVG for small icons to avoid dependencies.
- Update the stylesheet query string in `index.html` when changing CSS so the live custom domain fetches the newest stylesheet.
- Keep SEO metadata, JSON-LD, canonical URL, and social metadata aligned to `https://workplacelearning.tertiaryinfotech.com/`.
- Before finishing visual work, verify with Playwright at desktop and mobile widths and check for horizontal overflow, text clipping, and fixed WhatsApp overlap.

## Known violations

Do not copy these. Fix them when you touch the file.

- **Hero:** `assets/workplace-learning-hero.png` is static. CSS animation is limited to the WhatsApp button and the thank-you balloons. A pure CSS or SVG hero animation fits this site's no-build rule.
- **Images:** new images must be generated, not taken from a stock library.
