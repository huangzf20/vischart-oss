# Compose Hero Light Header Design

**Date:** 2026-07-21  
**Author:** Mike  
**Status:** Approved for planning

## Problem

The Compose (`CreatePage`) first viewport uses a saturated blue hero band with decorative circles. It guides newcomers but visually overpowers the prompt composer. Removing it entirely leaves the page looking bare.

## Goals

1. Keep a short first-viewport guide for newcomers (page purpose)
2. Make the prompt composer the clear visual focus
3. Avoid a loud color block competing with the input
4. Avoid a sparse/empty look after removing the banner

## Non-Goals

- Redesigning Home page branding
- Changing composer, option row, or Templates section behavior
- Adding new interactions, animations, or illustration assets
- Replacing brand tagline with a different product narrative

## Decision (locked)

**Approach:** Light text header (Approach 1)

Replace the solid blue hero band with centered title + one supporting line. No fill, no decorative circles, no card chrome.

| Topic | Choice |
| --- | --- |
| Page tone | Guidance page — explain briefly, do not steal focus |
| Title | `Turn Data into Stories` |
| Subcopy | Single line: `Attach documents with your metrics, describe what you need. AI generates data canvases for you.` |
| Title style | `clamp(24px, 2.6vw, 32px)`, heavy weight, tight tracking, `--ink` |
| Subcopy style | ~15px, line-height 1.5, muted gray `#5b6577` |
| Container | No background, no `::before` / `::after` circles; light vertical padding (~8–12px) |
| Content top padding | ~32px |
| Header → composer gap | ~24px |
| Brand intensity | Home owns brand spectacle; Compose keeps quiet orientation |

## Structure

Top to bottom in the first viewport:

1. Topbar (unchanged)
2. Light text header (replaces blue hero)
3. Composer (primary focus — existing)
4. Options row / Templates (unchanged)

## Implementation Scope

| File | Change |
| --- | --- |
| `src/pages/CreatePage.tsx` | Flatten hero subcopy to one paragraph (drop `<br />`) |
| `src/pages/CreatePage.module.css` | Restyle `.hero` as light text header; remove blue fill and circle decorations; adjust content top padding / composer margin as needed |
| Related tests | Update only if they assert hero structure/styles that no longer apply |

## Acceptance Criteria

1. Compose first viewport still shows title + guiding subcopy above the composer
2. No saturated hero color block or decorative circles remain
3. Composer remains the most prominent interactive surface
4. Page does not feel empty solely due to missing banner (spacing preserves rhythm)
5. Desktop and mobile: title scales via clamp; no layout breakage

## Out of Scope Follow-ups

- Further compressing vertical rhythm after Templates
- Localizing or A/B testing the subcopy
- Optional dismissible tip for first-time users
