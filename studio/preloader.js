    (function () {
      'use strict';

      // -------------------------------------------------------------------
      // A. CURATED MUSEUM-GRADE PIGMENT PALETTE
      // -------------------------------------------------------------------
      const PIGMENT_PALETTE = [
        { id: '01', name: 'CADMIUM VERMILION', hex: '#E24A2B', rgb: [226, 74, 43] },
        { id: '02', name: 'RAW OCHRE',         hex: '#E3A83B', rgb: [227, 168, 59] },
        { id: '03', name: 'ULTRAMARINE',       hex: '#234899', rgb: [35, 72, 153] },
        { id: '04', name: 'VERDIGRIS',         hex: '#2B7A62', rgb: [43, 122, 98] },
        { id: '05', name: 'MINERAL LILAC',     hex: '#B084CC', rgb: [176, 132, 204] }
      ];
const preloaderOverlay = document.getElementById('preloader-overlay');
// Refresh the local preview to replay. Deep links open the destination immediately.
if (location.hash || (matchMedia('(prefers-reduced-motion: reduce)').matches && !new URLSearchParams(location.search).has('replay'))) {
  preloaderOverlay.remove(); return;
}
const controller = new AbortController();
const {signal} = controller;
let animationFrame, deadline;
const underneath = document.querySelectorAll('body > .mast, body > main');
underneath.forEach(el=>el.inert=true);
function blockWheel(e){if(!e.ctrlKey){e.stopImmediatePropagation();e.preventDefault()}}
window.addEventListener('wheel',blockWheel,{capture:true,passive:false,signal});
window.addEventListener('keydown', e=>{
  if(e.ctrlKey || e.altKey || e.metaKey) return;
  e.stopImmediatePropagation();
  if(e.key==='Escape' || (e.key==='Enter' && !preloaderOverlay.contains(e.target))) {e.preventDefault();unlockPortfolio()}
}, {capture:true, signal});
window.addEventListener('hashchange',unlockPortfolio,{signal});
      
      
      const veilCanvas = document.getElementById('veil-canvas');
      const veilCtx = veilCanvas.getContext('2d');
      const charCanvas = document.getElementById('character-canvas');
      const charCtx = charCanvas.getContext('2d');

      // Offscreen Gouache Brushstroke Layer (composited under typography & 50mm loupe cutout)
      const offscreenPaintCanvas = document.createElement('canvas');
      const paintCtx = offscreenPaintCanvas.getContext('2d');

      const hudPigmentDot = document.getElementById('hud-pigment-dot');
      const hudProgressPercent = document.getElementById('hud-progress-percent');
      const hudPigmentName = document.getElementById('hud-pigment-name');
      const enterPortfolioBtn = document.getElementById('enter-portfolio-btn');
      const skipIntroBtn = document.getElementById('skip-intro-btn');
      const swatchContainer = document.getElementById('swatch-container');

      let width = window.innerWidth;
      let height = window.innerHeight;
      let dpr = Math.min(window.devicePixelRatio || 1, 2);
      let isUnlocked = false;
      let lastFrameTime = performance.now();
      let resizeTimer = null;

      const pointer = {
        x: width * 0.5,
        y: height * 0.5,
        smoothX: width * 0.5,
        smoothY: height * 0.5,
        prevX: null,
        prevY: null,
        isDown: false,
        hasMoved: false
      };

      // Ultra-Quick (~1.1s) Sprinting Art Director State
      const artist = {
        x: 0,
        y: 0,
        groundY: 0,
        squashY: 1,
        facing: 1,
        walkCycle: 0,
        brushSwing: 0,
        prevRibbonX: null,
        prevRibbonY: null,
        activePigmentIdx: 0,
        dipBounceTimer: 0,
        stampProgress: 0,
        finaleTimer: 0,
        isSprinting: false,
        userTargetX: null,
        progress: 0
      };

      let paintTins = [];
      let paintDroplets = [];
      let footprints = [];
      const swatchButtons = [];

      // -------------------------------------------------------------------
      // D. COMPACT TACTILE PIGMENT PALETTE DOCK
      // -------------------------------------------------------------------
      function buildPaletteDock() {
        if (!swatchContainer) return;
        swatchContainer.innerHTML = '';
        swatchButtons.length = 0;

        PIGMENT_PALETTE.forEach((swatch, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className =
            'w-4 h-4 rounded-full border border-white/40 hover:scale-125 transition-transform duration-150 cursor-pointer';
          btn.style.backgroundColor = swatch.hex;
          btn.setAttribute('aria-label', `Dip brush in ${swatch.name}`);
          btn.addEventListener('click', () => switchArtistPigment(idx, true));
          swatchContainer.appendChild(btn);
          swatchButtons.push(btn);
        });

        highlightActiveSwatch(artist.activePigmentIdx);
      }

      function highlightActiveSwatch(activeIdx) {
        swatchButtons.forEach((btn, idx) => {
          if (idx === activeIdx) {
            btn.classList.add('ring-2', 'ring-white', 'scale-125');
          } else {
            btn.classList.remove('ring-2', 'ring-white', 'scale-125');
          }
        });
      }

      function spawnPigmentSplash(x, y, hex, count = 7) {
        for (let i = 0; i < count; i++) {
          const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
          const speed = 70 + Math.random() * 140;
          paintDroplets.push({
            x,
            y: y - 4,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 90,
            radius: 2 + Math.random() * 2.5,
            hex,
            life: 0.3 + Math.random() * 0.2,
            maxLife: 0.5
          });
        }
      }

      function switchArtistPigment(idx, triggerDipBounce) {
        artist.activePigmentIdx = idx % PIGMENT_PALETTE.length;
        const swatch = PIGMENT_PALETTE[artist.activePigmentIdx];
        hudPigmentDot.style.backgroundColor = swatch.hex;
        hudPigmentName.textContent = swatch.name;
        highlightActiveSwatch(artist.activePigmentIdx);

        if (triggerDipBounce) {
          artist.dipBounceTimer = 0.14;
          spawnPigmentSplash(artist.x + artist.facing * 22, artist.y - 8, swatch.hex, 8);
        }
      }

      // -------------------------------------------------------------------
      // E. INITIALIZE GALLERY STAGE & STEPPING-STONE PIGMENT POTS
      // -------------------------------------------------------------------
      function initScene() {
        width = window.innerWidth;
        height = window.innerHeight;
        dpr = Math.min(window.devicePixelRatio || 1, 2);

        [veilCanvas, charCanvas, offscreenPaintCanvas].forEach((cvs) => {
          cvs.width = Math.floor(width * dpr);
          cvs.height = Math.floor(height * dpr);
        });

        [veilCanvas, charCanvas].forEach((cvs) => {
          cvs.style.width = width + 'px';
          cvs.style.height = height + 'px';
        });

        paintCtx.save();
        paintCtx.scale(dpr, dpr);
        paintCtx.clearRect(0, 0, width, height);
        paintCtx.restore();

        const marginX = width < 640 ? 40 : 104;
        const spanX = width - marginX * 2;
        artist.groundY = height < 640 ? height * 0.68 : height * 0.65;

        artist.x = marginX;
        artist.y = artist.groundY;
        artist.squashY = 1;
        artist.facing = 1;
        artist.walkCycle = 0;
        artist.brushSwing = 0;
        artist.prevRibbonX = null;
        artist.prevRibbonY = null;
        artist.progress = 0;
        artist.stampProgress = 0;
        artist.finaleTimer = 0;
        artist.userTargetX = null;

        pointer.prevX = null;
        pointer.prevY = null;

        paintDroplets = [];
        footprints = [];

        // 4 Pigment Pots spaced cleanly along the architectural baseline
        const potPositions = [0.2, 0.42, 0.64, 0.84];
        paintTins = potPositions.map((ratio, idx) => ({
          x: marginX + spanX * ratio,
          y: artist.groundY,
          swatch: PIGMENT_PALETTE[(idx + 1) % PIGMENT_PALETTE.length],
          pigmentIdx: (idx + 1) % PIGMENT_PALETTE.length,
          dipped: false,
          bounce: 0
        }));

        switchArtistPigment(0, false);
        updateProgressHUD(0);
        renderGallerySheetComposite();
      }

      // -------------------------------------------------------------------
      // F. CRYSTAL-CLEAR COMPOSITE: PAPER -> GOUACHE RIBBON -> TYPOGRAPHY -> LOUPE
      // -------------------------------------------------------------------
      function renderGallerySheetComposite() {
        veilCtx.save();
        veilCtx.scale(dpr, dpr);
        veilCtx.globalCompositeOperation = 'source-over';

        // 1. Warm Archival Gallery Paper (#F5F3EE)
        veilCtx.fillStyle = '#F5F3EE';
        veilCtx.fillRect(0, 0, width, height);

        // 2. Subtle Architectural Swiss Grid
        const gridSize = width < 768 ? 64 : 112;
        veilCtx.strokeStyle = 'rgba(17, 17, 16, 0.05)';
        veilCtx.lineWidth = 1;
        veilCtx.beginPath();
        for (let x = gridSize; x < width; x += gridSize) {
          veilCtx.moveTo(x + 0.5, 0);
          veilCtx.lineTo(x + 0.5, height);
        }
        for (let y = gridSize; y < height; y += gridSize) {
          veilCtx.moveTo(0, y + 0.5);
          veilCtx.lineTo(width, y + 0.5);
        }
        veilCtx.stroke();

        // 3. Composite Multi-Pigment Gouache Brushstrokes Directly Onto the Paper
        veilCtx.drawImage(offscreenPaintCanvas, 0, 0, width, height);

        // 4. Corner Print Registration Marks
        const regInset = width < 640 ? 24 : 48;
        const corners = [
          [regInset, regInset + 46],
          [width - regInset, regInset + 46],
          [regInset, height - regInset - 46],
          [width - regInset, height - regInset - 46]
        ];
        veilCtx.strokeStyle = 'rgba(17, 17, 16, 0.3)';
        veilCtx.lineWidth = 1;
        corners.forEach(([cx, cy]) => {
          veilCtx.beginPath();
          veilCtx.arc(cx, cy, 5.5, 0, Math.PI * 2);
          veilCtx.moveTo(cx - 10, cy);
          veilCtx.lineTo(cx + 10, cy);
          veilCtx.moveTo(cx, cy - 10);
          veilCtx.lineTo(cx, cy + 10);
          veilCtx.stroke();
        });

        // 5. Razor-Sharp Monumental "SRIRAM" Serif Typography ABOVE the Paint Ribbon
        const titleSize = Math.min(width * 0.175, 204);
        const centerX = width * 0.5;
        const centerY = height * 0.43;

        veilCtx.textAlign = 'center';
        veilCtx.textBaseline = 'middle';
        veilCtx.font = `500 ${titleSize}px "Cormorant Garamond", Georgia, serif`;

        // Architectural hairline outline
        veilCtx.strokeStyle = 'rgba(17, 17, 16, 0.25)';
        veilCtx.lineWidth = 1.25;
        veilCtx.strokeText('SRIRAM', centerX, centerY);

        // Progressive Ink Fill synced cleanly to the Art Director's brush sweep
        const metrics = veilCtx.measureText('SRIRAM');
        const textWidth = metrics.width || width * 0.65;
        const fillRatio = Math.max(0, Math.min(1, artist.progress / 100));

        if (fillRatio > 0.005) {
          veilCtx.save();
          veilCtx.beginPath();
          veilCtx.rect(
            centerX - textWidth * 0.54,
            centerY - titleSize * 0.72,
            textWidth * 1.08 * fillRatio,
            titleSize * 1.44
          );
          veilCtx.clip();

          veilCtx.fillStyle = '#111110';
          veilCtx.fillText('SRIRAM', centerX, centerY);
          veilCtx.restore();
        }

        // Crisp Editorial Sub-caption
        veilCtx.font = `600 ${width < 640 ? 9 : 11}px "JetBrains Mono", monospace`;
        veilCtx.fillStyle = 'rgba(17, 17, 16, 0.65)';
        veilCtx.fillText(
          'VISUAL DIRECTION  •  TACTILE SYSTEMS  •  ARCHIVE 2026',
          centerX,
          centerY + titleSize * 0.52
        );

        // 6. Crystal-Clear 50mm Optical Viewfinder Aperture (Cuts cleanly through paper + paint!)
        if (pointer.hasMoved) {
          const lensRadius = width < 640 ? 54 : 78;
          veilCtx.globalCompositeOperation = 'destination-out';
          veilCtx.beginPath();
          veilCtx.arc(pointer.smoothX, pointer.smoothY, lensRadius - 2, 0, Math.PI * 2);
          veilCtx.fill();
        }

        veilCtx.restore();
      }

      // -------------------------------------------------------------------
      // G. SILKY CALLIGRAPHIC GOUACHE RIBBON ENGINE
      // -------------------------------------------------------------------
      function paintCalligraphicRibbon(x0, y0, x1, y1, ribbonWidth, swatch, alphaBoost = 1) {
        if (x0 === null || y0 === null) return;
        const dist = Math.hypot(x1 - x0, y1 - y0);
        if (dist < 0.8) return;

        const angle = Math.atan2(y1 - y0, x1 - x0);
        const perpX = -Math.sin(angle);
        const perpY = Math.cos(angle);

        paintCtx.save();
        paintCtx.scale(dpr, dpr);
        paintCtx.globalCompositeOperation = 'source-over';
        paintCtx.lineCap = 'round';

        const [r, g, b] = swatch.rgb;
        const bristleCount = 14;
        for (let i = 0; i < bristleCount; i++) {
          const u = (i / (bristleCount - 1)) * 2 - 1;
          const lateral = u * (ribbonWidth * 0.5);
          const shade = u * 18;
          const alpha = (0.36 + (1 - Math.abs(u)) * 0.32) * alphaBoost;

          paintCtx.strokeStyle = `rgba(${Math.min(255, Math.max(0, r + shade))}, ${Math.min(
            255,
            Math.max(0, g + shade)
          )}, ${Math.min(255, Math.max(0, b + shade))}, ${alpha})`;
          paintCtx.lineWidth = 2.1 + (i % 2) * 1.15;
          paintCtx.beginPath();
          paintCtx.moveTo(x0 + perpX * lateral, y0 + perpY * lateral);
          paintCtx.lineTo(x1 + perpX * lateral, y1 + perpY * lateral);
          paintCtx.stroke();
        }
        paintCtx.restore();
      }

      // -------------------------------------------------------------------
      // H. EXPRESSIVE SPRINTING LITTLE ART DIRECTOR RIG
      // -------------------------------------------------------------------
      function drawArtDirectorCharacter(ctx) {
        const activeSwatch = PIGMENT_PALETTE[artist.activePigmentIdx];
        const scale = width < 640 ? 0.88 : 1.06;
        const isFinale = artist.finaleTimer > 0;
        const bob = !isFinale ? Math.abs(Math.sin(artist.walkCycle)) * 5.5 : 0;
        const dipOffset = artist.dipBounceTimer > 0 ? Math.sin((artist.dipBounceTimer / 0.14) * Math.PI) * 8 : 0;
        const stride = !isFinale ? Math.sin(artist.walkCycle) * 13 : 5;

        // Ground shadow
        ctx.save();
        ctx.fillStyle = 'rgba(17, 17, 16, 0.13)';
        ctx.beginPath();
        ctx.ellipse(artist.x, artist.groundY + 2, 18 * scale, 4.2 * scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Character Root Transform with dynamic sprint lean
        ctx.save();
        ctx.translate(artist.x, artist.y - bob + dipOffset);
        ctx.rotate((!isFinale ? 0.11 : 0) * artist.facing);
        ctx.scale(artist.facing * scale, scale * artist.squashY);

        // 1. Articulated Studio Legs
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';

        ctx.beginPath();
        ctx.moveTo(-3, -24);
        ctx.lineTo(-4 - stride * 0.85, -4);
        ctx.stroke();
        ctx.fillStyle = '#111110';
        ctx.beginPath();
        ctx.roundRect(-8 - stride * 0.85, -6, 11, 6, 3);
        ctx.fill();

        ctx.beginPath();
        ctx.moveTo(3, -24);
        ctx.lineTo(4 + stride * 0.85, -4);
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(0 + stride * 0.85, -6, 12, 6, 3);
        ctx.fill();

        // 2. Back Arm & Wooden Artist Palette
        ctx.save();
        ctx.translate(-8, -42);
        ctx.rotate(-0.2 + Math.sin(artist.walkCycle + Math.PI) * 0.14);
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-10, 12);
        ctx.stroke();

        ctx.fillStyle = '#D9B382';
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.ellipse(-15, 13, 12, 7.5, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        PIGMENT_PALETTE.forEach((p, idx) => {
          const a = -0.8 + idx * 0.45;
          ctx.fillStyle = p.hex;
          ctx.beginPath();
          ctx.arc(-15 + Math.cos(a) * 6.5, 13 + Math.sin(a) * 4, 2.1, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();

        // 3. Tailored Studio Chore Coat
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-11, -48);
        ctx.lineTo(11, -48);
        ctx.lineTo(14, -20);
        ctx.lineTo(-13, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(0, -48);
        ctx.lineTo(0, -20);
        ctx.strokeStyle = 'rgba(17, 17, 16, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.stroke();

        // 4. Wind-Trailing Pigment Scarf
        const scarfWave = Math.sin(artist.walkCycle * 1.3) * 5;
        ctx.strokeStyle = activeSwatch.hex;
        ctx.lineWidth = 4.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-6, -49);
        ctx.quadraticCurveTo(-22, -49 + scarfWave, -34, -41 - scarfWave * 0.6);
        ctx.stroke();

        ctx.fillStyle = activeSwatch.hex;
        ctx.beginPath();
        ctx.roundRect(-10, -51, 20, 5.5, 2.5);
        ctx.fill();

        // 5. Head, Round Architectural Glasses & French Beret
        ctx.fillStyle = '#F7DFC6';
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(1, -61, 10.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(5.5, -61.5, 3.6, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#111110';
        ctx.beginPath();
        ctx.arc(6.3, -61.5, 1.3, 0, Math.PI * 2);
        ctx.fill();

        // Signature Beret
        ctx.save();
        ctx.translate(0, -70);
        ctx.rotate(isFinale ? 0.28 : -0.18);
        ctx.fillStyle = '#111110';
        ctx.beginPath();
        ctx.ellipse(-1, -1, 14, 5.5, -0.08, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = activeSwatch.hex;
        ctx.beginPath();
        ctx.arc(-2, -6.5, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 6. Front Arm & Oversized Flat Brush
        const shoulderX = 6;
        const shoulderY = -44;
        const armAngle = isFinale ? -1.15 : -0.3 + Math.sin(artist.brushSwing) * 0.38;

        ctx.save();
        ctx.translate(shoulderX, shoulderY);
        ctx.rotate(armAngle);

        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 4.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(18, -2);
        ctx.stroke();

        // Wooden Brush Handle
        ctx.fillStyle = '#8C583A';
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.roundRect(14, -4.5, 26, 4.5, 2);
        ctx.fill();
        ctx.stroke();

        // Brass Ferrule
        ctx.fillStyle = '#D4AF37';
        ctx.fillRect(39, -5.5, 6, 6.5);
        ctx.strokeRect(39, -5.5, 6, 6.5);

        // Pigment-Loaded Flat Bristles
        ctx.fillStyle = activeSwatch.hex;
        ctx.beginPath();
        ctx.roundRect(45, -7, 12, 9.5, 2);
        ctx.fill();
        ctx.stroke();

        ctx.restore();
        ctx.restore();
      }

      // -------------------------------------------------------------------
      // I. VERMILION EXHIBITION SEAL STAMP & 50MM OPTICAL LOUPE BEZEL
      // -------------------------------------------------------------------
      function drawExhibitionStamp(ctx, progress) {
        if (progress <= 0) return;
        const marginX = width < 640 ? 48 : 112;
        const stampX = width - marginX;
        const stampY = height * 0.25;
        const ease = Math.min(1, progress);
        const scale = 1.4 - ease * 0.4;

        ctx.save();
        ctx.translate(stampX, stampY);
        ctx.scale(scale, scale);
        ctx.rotate(-0.14);
        ctx.globalAlpha = ease;

        ctx.strokeStyle = '#E24A2B';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.stroke();

        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(0, 0, 27, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#E24A2B';
        ctx.font = '700 8.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CURATED', 0, -6);
        ctx.fillText("AD '26", 0, 6);
        ctx.restore();
      }

      function drawInteractiveToolsOverlay(ctx, activeSwatch) {
        if (!pointer.hasMoved) return;

        const lensRadius = width < 640 ? 54 : 78;
        const lx = pointer.smoothX;
        const ly = pointer.smoothY;

        // Crisp 50mm Optical Loupe Ring
        ctx.save();
        ctx.strokeStyle = '#111110';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, lensRadius, 0, Math.PI * 2);
        ctx.stroke();

        // Glass specular rim highlight
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(lx, ly, lensRadius - 2.5, -Math.PI * 0.75, -Math.PI * 0.15);
        ctx.stroke();
        ctx.restore();

        // Miniature Flat Brush Nib when dragging to paint
        if (pointer.isDown) {
          ctx.save();
          ctx.translate(lx, ly);
          ctx.rotate(-0.65);

          ctx.fillStyle = activeSwatch.hex;
          ctx.strokeStyle = '#111110';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.roundRect(-2, -6, 12, 12, 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#D4AF37';
          ctx.fillRect(10, -5.5, 6, 11);
          ctx.strokeRect(10, -5.5, 6, 11);

          ctx.fillStyle = '#8C583A';
          ctx.beginPath();
          ctx.roundRect(16, -4, 24, 8, 3);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // -------------------------------------------------------------------
      // K. RENDER CHARACTER & BASELINE LAYER
      // -------------------------------------------------------------------
      function renderSceneLayer(dt) {
        charCtx.save();
        charCtx.scale(dpr, dpr);
        charCtx.clearRect(0, 0, width, height);

        const activeSwatch = PIGMENT_PALETTE[artist.activePigmentIdx];

        // 1. Crisp Architectural Studio Baseline
        charCtx.strokeStyle = 'rgba(17, 17, 16, 0.25)';
        charCtx.lineWidth = 1.25;
        charCtx.beginPath();
        charCtx.moveTo(32, artist.groundY + 2);
        charCtx.lineTo(width - 32, artist.groundY + 2);
        charCtx.stroke();

        // 2. Fading Colored Footprints
        for (let i = footprints.length - 1; i >= 0; i--) {
          const fp = footprints[i];
          fp.life -= dt;
          if (fp.life <= 0) {
            footprints.splice(i, 1);
            continue;
          }
          charCtx.save();
          charCtx.globalAlpha = Math.min(0.45, fp.life * 0.45);
          charCtx.fillStyle = fp.hex;
          charCtx.beginPath();
          charCtx.ellipse(fp.x, fp.y + 1, 5, 2, 0, 0, Math.PI * 2);
          charCtx.fill();
          charCtx.restore();
        }

        // 3. Stepping-Stone Pigment Pots & Droplets
        paintTins.forEach((tin) => {
          if (tin.bounce > 0) tin.bounce = Math.max(0, tin.bounce - dt * 5.5);
          const bounceY = Math.sin(tin.bounce * Math.PI) * 8;

          charCtx.save();
          charCtx.translate(tin.x, tin.y - bounceY);

          charCtx.fillStyle = '#FFFFFF';
          charCtx.strokeStyle = '#111110';
          charCtx.lineWidth = 1.5;
          charCtx.beginPath();
          charCtx.roundRect(-8.5, -11, 17, 12, 3);
          charCtx.fill();
          charCtx.stroke();

          charCtx.fillStyle = tin.swatch.hex;
          charCtx.fillRect(-7.5, -8, 15, 5.5);
          charCtx.beginPath();
          charCtx.ellipse(0, -11, 8.5, 2.3, 0, 0, Math.PI * 2);
          charCtx.fill();
          charCtx.stroke();
          charCtx.restore();
        });

        for (let i = paintDroplets.length - 1; i >= 0; i--) {
          const drop = paintDroplets[i];
          drop.life -= dt;
          if (drop.life <= 0) {
            paintDroplets.splice(i, 1);
            continue;
          }
          drop.vy += 420 * dt;
          drop.x += drop.vx * dt;
          drop.y += drop.vy * dt;

          charCtx.save();
          charCtx.globalAlpha = Math.max(0, drop.life / drop.maxLife);
          charCtx.fillStyle = drop.hex;
          charCtx.beginPath();
          charCtx.arc(drop.x, drop.y, drop.radius, 0, Math.PI * 2);
          charCtx.fill();
          charCtx.restore();
        }

        // 4. Sprinting Little Art Director & Sweeping Multi-Pigment Ribbon
        drawArtDirectorCharacter(charCtx);

        // Sweep a bold, sculptural ribbon across the canvas directly behind "SRIRAM"
        const ribbonX = artist.x + artist.facing * 26;
        const ribbonY = height * 0.44 + Math.sin(artist.progress * 0.085) * (height * 0.075);
        const ribbonWidth = width < 640 ? 34 : 56;

        if (artist.finaleTimer <= 0) {
          paintCalligraphicRibbon(
            artist.prevRibbonX,
            artist.prevRibbonY,
            ribbonX,
            ribbonY,
            ribbonWidth,
            activeSwatch,
            0.9
          );
        }

        artist.prevRibbonX = ribbonX;
        artist.prevRibbonY = ribbonY;

        // 5. Exhibition Seal Stamp & 50mm Optical Loupe Ring
        drawExhibitionStamp(charCtx, artist.stampProgress);
        drawInteractiveToolsOverlay(charCtx, activeSwatch);
        charCtx.restore();
      }

      // -------------------------------------------------------------------
      // L. ULTRA-QUICK (~1.1S) ANIMATION LOOP & INTERACTIVE POINTER SWEEPING
      // -------------------------------------------------------------------
      function updateProgressHUD(pct) {
        const clamped = Math.max(0, Math.min(100, Math.round(pct)));
        hudProgressPercent.textContent = `${String(clamped).padStart(2, '0')}%`;
      }

      function tick(now) {
        const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
        lastFrameTime = now;

        if (!isUnlocked) {
          pointer.smoothX += (pointer.x - pointer.smoothX) * 0.36;
          pointer.smoothY += (pointer.y - pointer.smoothY) * 0.36;

          // Interactive Calligraphic Brush Painting when dragging
          if (pointer.hasMoved && pointer.prevX !== null && pointer.isDown) {
            const moveDist = Math.hypot(pointer.smoothX - pointer.prevX, pointer.smoothY - pointer.prevY);
            if (moveDist > 1.2) {
              const activeSwatch = PIGMENT_PALETTE[artist.activePigmentIdx];
              const toolSize = width < 640 ? 32 : 48;
              paintCalligraphicRibbon(
                pointer.prevX,
                pointer.prevY,
                pointer.smoothX,
                pointer.smoothY,
                toolSize,
                activeSwatch,
                0.88
              );
            }
          }
          pointer.prevX = pointer.smoothX;
          pointer.prevY = pointer.smoothY;

          // Ultra-Quick (~1.08s) Art Director Sprint Choreography
          const marginX = width < 640 ? 40 : 104;
          const startX = marginX;
          const endX = width - marginX;
          const totalSpan = Math.max(120, endX - startX);

          if (artist.dipBounceTimer > 0) artist.dipBounceTimer = Math.max(0, artist.dipBounceTimer - dt);
          if (artist.finaleTimer > 0) {
            artist.finaleTimer += dt;
            artist.stampProgress = Math.min(1, artist.finaleTimer * 6.5);
          }
          artist.squashY += (1 - artist.squashY) * 0.25;

          let destX = endX;
          if (artist.userTargetX !== null) {
            destX = Math.max(startX, Math.min(endX, artist.userTargetX));
            if (Math.abs(destX - artist.x) < 16) artist.userTargetX = null;
          }

          const dir = destX >= artist.x ? 1 : -1;
          artist.facing = dir;

          // Lightning-fast 1.08s traversal across the stage!
          const baseSpeed = totalSpan / 1.08;
          const speed = baseSpeed * (artist.isSprinting ? 1.65 : 1.0) * (artist.finaleTimer > 0 ? 0.0 : 1.0);

          const prevStep = Math.floor(artist.walkCycle / Math.PI);
          const lastX = artist.x;
          artist.x += dir * Math.min(speed * dt, Math.abs(destX - artist.x));
          artist.walkCycle += dt * 22;
          artist.brushSwing += dt * 15;

          if (Math.floor(artist.walkCycle / Math.PI) !== prevStep && artist.finaleTimer === 0) {
            const swatch = PIGMENT_PALETTE[artist.activePigmentIdx];
            footprints.push({ x: artist.x, y: artist.y, hex: swatch.hex, life: 0.75 });
          }

          // Dip-on-the-run into stepping-stone pigment pots
          paintTins.forEach((tin) => {
            if (!tin.dipped && (Math.abs(artist.x - tin.x) < 20 || (lastX - tin.x) * (artist.x - tin.x) <= 0)) {
              tin.dipped = true;
              tin.bounce = 1;
              switchArtistPigment(tin.pigmentIdx, true);
            }
          });

          const journeyPct = ((artist.x - startX) / totalSpan) * 100;
          artist.progress = Math.max(artist.progress, Math.min(100, journeyPct));
          updateProgressHUD(artist.progress);

          // Stamp Exhibition Seal at 100% -> Lift Curtain Immediately!
          if (artist.x >= endX - 4 && artist.userTargetX === null && artist.finaleTimer === 0) {
            artist.finaleTimer = 0.01;
            artist.progress = 100;
            updateProgressHUD(100);
            setTimeout(() => {
              if (!isUnlocked) unlockPortfolio();
            }, 170);
          }

          renderGallerySheetComposite();
          renderSceneLayer(dt);
        }

        if (!isUnlocked) animationFrame = requestAnimationFrame(tick);
      }

      // -------------------------------------------------------------------
      // M. POINTER & TOUCH INTERACTIONS
      // -------------------------------------------------------------------
      function updatePointerCoords(clientX, clientY) {
        pointer.x = clientX;
        pointer.y = clientY;
        pointer.hasMoved = true;
      }

      veilCanvas.addEventListener('mousemove', (e) => {
        updatePointerCoords(e.clientX, e.clientY);
        if (e.buttons === 1 && !isUnlocked) {
          artist.userTargetX = e.clientX;
          artist.isSprinting = true;
        }
      });

      veilCanvas.addEventListener('mousedown', (e) => {
        if (isUnlocked) return;
        pointer.isDown = true;
        updatePointerCoords(e.clientX, e.clientY);
        artist.userTargetX = e.clientX;
        artist.isSprinting = true;

        const swatch = PIGMENT_PALETTE[artist.activePigmentIdx];
        spawnPigmentSplash(e.clientX, e.clientY, swatch.hex, 7);
      });

      window.addEventListener('mouseup', () => {
        pointer.isDown = false;
        artist.isSprinting = false;
      }, { signal });

      veilCanvas.addEventListener(
        'touchstart',
        (e) => {
          if (e.touches.length > 0 && !isUnlocked) {
            const t = e.touches[0];
            pointer.isDown = true;
            updatePointerCoords(t.clientX, t.clientY);
            artist.userTargetX = t.clientX;
            artist.isSprinting = true;
          }
        },
        { passive: true }
      );

      veilCanvas.addEventListener(
        'touchmove',
        (e) => {
          if (e.touches.length > 0 && !isUnlocked) {
            const t = e.touches[0];
            updatePointerCoords(t.clientX, t.clientY);
            artist.userTargetX = t.clientX;
          }
        },
        { passive: true }
      );

      veilCanvas.addEventListener('touchend', () => {
        pointer.isDown = false;
        artist.isSprinting = false;
      });
function unlockPortfolio() {
  if (isUnlocked) return;
  isUnlocked=true;
  cancelAnimationFrame(animationFrame);
  clearTimeout(resizeTimer);
  clearTimeout(deadline);
  controller.abort();
  preloaderOverlay.classList.add('is-dissolving');
  underneath.forEach(el=>el.inert=false);
  setTimeout(()=>preloaderOverlay.remove(),520);
}
      skipIntroBtn.addEventListener('click', unlockPortfolio);
      enterPortfolioBtn.addEventListener('click', unlockPortfolio);
window.addEventListener('resize',()=>{
  clearTimeout(resizeTimer);
  resizeTimer=setTimeout(()=>{if(!isUnlocked) initScene()},160);
}, {signal});
function startScene(){
  if(isUnlocked) return;
  try{
    initScene();
    preloaderOverlay.classList.add('ready');
    lastFrameTime=performance.now();
    animationFrame=requestAnimationFrame(tick);
  }catch(error){unlockPortfolio(); console.error(error)}
}
deadline=setTimeout(unlockPortfolio,8000);
buildPaletteDock();
const fonts=document.fonts;
const faces=['500 100px "Cormorant Garamond"','600 11px "JetBrains Mono"','400 11px "JetBrains Mono"'];
if(fonts) Promise.race([Promise.allSettled(faces.map(face=>fonts.load(face))),new Promise(done=>setTimeout(done,350))]).then(startScene);
else startScene();
    })();