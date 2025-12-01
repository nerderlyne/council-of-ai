# Assets

Place your DAO logo and other assets here.

## DAO Logo

For the metadata generator, add your DAO logo as:
- **Filename:** `dao-logo.svg` or `dao-logo.png`
- **Format:** SVG (recommended) or PNG
- **Recommended size:** 512x512 pixels
- **SVG file size:** Usually 1-3 KB (much smaller than PNG!)

The image will be base64-encoded and embedded directly in the metadata JSON.

## Generating SVG Logos

Use the built-in SVG generator for quick branded logos:

```bash
pnpm generate-svg-logo
```

This creates a clean logo with:
- Centered emoji of your choice
- Beautiful gradient background
- Decorative elements
- Perfect square aspect ratio

Edit `scripts/generate-svg-logo.ts` to customize:
- Choose from 8 presets (robot, governance, lightning, crystal, etc.)
- Or fully customize colors and emoji

## Why SVG?

**Advantages over PNG:**
- ✅ **10-100x smaller file size** (~1-3 KB vs 50-200 KB)
- ✅ **Infinite scalability** - No quality loss at any size
- ✅ **Lower gas costs** - 10-20K gas vs 800K-3M gas
- ✅ **Easy to edit** - Plain text format
- ✅ **Supports gradients and effects**

**SVG is perfect for:**
- Simple logos with emoji
- Geometric designs
- Text-based branding
- Gradient backgrounds

**Use PNG for:**
- Complex photographs
- Detailed illustrations
- Logos with many colors/effects

## Tips for Creating DAO Logos

1. **Use square aspect ratio** - Looks best in most interfaces (512x512)
2. **Keep it simple** - Simple designs = smaller files = lower gas
3. **Test at small sizes** - Ensure it's readable at 32x32 pixels
4. **Use web-safe fonts** - Or convert text to paths
5. **Optimize SVGs** - Remove unnecessary attributes and whitespace

## File Size and Gas Cost Comparison

| Format | File Size | Base64 Size | Estimated Gas |
|--------|-----------|-------------|---------------|
| **SVG** (simple) | 1-2 KB | ~2 KB | ~30K gas |
| **SVG** (detailed) | 3-5 KB | ~6 KB | ~100K gas |
| PNG (optimized) | 10 KB | ~13 KB | ~200K gas |
| PNG (standard) | 50 KB | ~67 KB | ~1M gas |
| PNG (high-res) | 200 KB | ~267 KB | ~4M gas |

**Recommendation:** Use SVG for 95%+ gas savings! 🎉
