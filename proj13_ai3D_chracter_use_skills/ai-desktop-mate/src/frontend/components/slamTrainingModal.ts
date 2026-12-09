/**
 * MicroDuck SLAM & Navigation Studio Modal HTML.
 * 2-column Robotics Command Center:
 * - Left: 2D Map Editor + Live SLAM View (Costmap, Keep-Out, LiDAR, A*, DWA, AMCL, Dock, Dynamic Obstacle)
 * - Right: Duck Eye RGB-D / Depth camera feed, KPIs, Sim-to-Real controls, Teleop D-Pad, NL Mission bar, event log
 *
 * Strictly zero emojis (SVG icons & technical labels only).
 */

export const slamTrainingModalHtml = `
  <div id="slam-training-modal" class="glass-panel slam-modal hidden" role="dialog" aria-label="MicroDuck SLAM and Navigation Studio">
    <div class="slam-modal-header" id="slam-modal-drag-handle">
      <div class="slam-modal-title-wrap">
        <span class="slam-title-icon" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9"></circle>
            <circle cx="12" cy="12" r="5"></circle>
            <path d="M12 3v4"></path>
            <path d="M12 12l4.5-4.5"></path>
            <circle cx="12" cy="12" r="1.5" fill="currentColor"></circle>
          </svg>
        </span>
        <div class="slam-title-group">
          <span class="slam-modal-title">MicroDuck SLAM &amp; Navigation Studio</span>
          <span class="slam-modal-subtitle">Sim-to-Real ICP + Loop Closure + AMCL + DWA + RGB-D</span>
        </div>
        <span id="slam-status-badge" class="slam-status-badge">STANDBY</span>
      </div>

      <div class="slam-header-right">
        <div class="slam-battery-pill" title="Robot Battery Level">
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="2" y="7" width="18" height="10" rx="2"></rect>
            <path d="M22 11v2"></path>
          </svg>
          <div class="slam-battery-track">
            <div id="slam-battery-fill" class="slam-battery-fill" style="width: 100%"></div>
          </div>
          <span id="slam-battery-pct" class="slam-battery-pct">100%</span>
        </div>

        <button id="btn-slam-close" class="slam-icon-btn" title="Dong SLAM Studio">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M18 6 6 18"></path>
            <path d="m6 6 12 12"></path>
          </svg>
        </button>
      </div>
    </div>

    <div class="slam-mode-bar">
      <div class="slam-mode-tabs" role="tablist" aria-label="Che do dieu khien SLAM">
        <button class="slam-mode-tab active" data-slam-mode="auto_forage" title="Tu dong kham pha + tim thuc an + mang ve Dock">Auto Forage</button>
        <button class="slam-mode-tab" data-slam-mode="explore_only" title="Uu tien Frontier Exploration quet toan bo ban do">Explore Map</button>
        <button class="slam-mode-tab" data-slam-mode="goto_goal" title="Di chuyen toi diem Waypoint da dat tren ban do">Go-To Waypoint</button>
        <button class="slam-mode-tab" data-slam-mode="teleop" title="Lai thu cong bang D-Pad hoac ban phim WASD / mui ten">Teleop WASD</button>
      </div>
      <div class="slam-layer-bar">
        <button class="slam-layer-pill active" data-slam-layer="lidar" title="Hien thi tia quet LiDAR 96 tia">LiDAR</button>
        <button class="slam-layer-pill active" data-slam-layer="costmap" title="Hien thi Costmap vung nguy hiem quanh tuong">Costmap</button>
        <button class="slam-layer-pill active" data-slam-layer="paths" title="Hien thi duong A* va fan quy dao DWA">A*+DWA</button>
        <button class="slam-layer-pill active" data-slam-layer="trail" title="Hien thi quy dao da di">Quy dao</button>
        <button class="slam-layer-pill active" data-slam-layer="fov" title="Hien thi vung nhin RGB-D 76 do">FOV</button>
        <button class="slam-layer-pill" data-slam-layer="amcl" title="Hien thi dam may hat AMCL">AMCL</button>
      </div>
    </div>

    <div class="slam-studio-body">
      <!-- LEFT COLUMN: 2D Map Editor + Live SLAM View -->
      <div class="slam-left-col">
        <div class="slam-canvas-wrap">
          <canvas id="slam-map-canvas" width="460" height="322"></canvas>
          <div class="slam-canvas-hint">Keo chuot trai de ve/xoa tuong hoac Keep-Out &bull; Bam de tha thuc an, dat Waypoint hoac Kidnap robot</div>
        </div>

        <div class="slam-toolbar-row">
          <div class="slam-tool-group" role="group" aria-label="Cong cu ban do">
            <button class="slam-tool-btn active" data-slam-tool="wall" title="Ve tuong moi">Ve tuong</button>
            <button class="slam-tool-btn" data-slam-tool="erase" title="Xoa tuong hoac Keep-Out">Xoa</button>
            <button class="slam-tool-btn" data-slam-tool="keepout" title="Ve vung cam Keep-Out (Costmap vo cuc)">Keep-Out</button>
            <button class="slam-tool-btn" data-slam-tool="food" title="Bam len ban do de tha thuc an">Tha thuc an</button>
            <button class="slam-tool-btn" data-slam-tool="waypoint" title="Bam len ban do de dat dich Go-To">Waypoint</button>
            <button class="slam-tool-btn" data-slam-tool="kidnap" title="Dich chuyen dot ngot robot de thu AMCL Relocalize">Kidnap</button>
          </div>
          <div class="slam-brush-group" role="group" aria-label="Kich thuoc co">
            <button class="slam-brush-btn active" data-slam-brush="0" title="Co 1x1 o">1x1</button>
            <button class="slam-brush-btn" data-slam-brush="1" title="Co 2x2 / 3x3 o">2x2</button>
          </div>
        </div>

        <div class="slam-preset-row">
          <span class="slam-row-label">Map:</span>
          <div class="slam-preset-group">
            <button class="slam-preset-btn" data-slam-preset="empty">Phong trong</button>
            <button class="slam-preset-btn active" data-slam-preset="u_maze">Me cung U</button>
            <button class="slam-preset-btn" data-slam-preset="mini_office">Van phong</button>
            <button class="slam-preset-btn" data-slam-preset="warehouse">Kho hang</button>
            <button class="slam-preset-btn" data-slam-preset="spiral_lab">Xoan oc</button>
            <button class="slam-preset-btn" data-slam-preset="apartment">Can ho</button>
            <button class="slam-preset-btn" data-slam-preset="random_maze">Ngau nhien</button>
          </div>
          <div class="slam-io-group">
            <button id="btn-slam-save-map" class="slam-mini-btn" title="Luu ban do hien tai vao trinh duyet">Luu Map</button>
            <button id="btn-slam-load-map" class="slam-mini-btn" title="Nap ban do da luu">Nap Map</button>
          </div>
        </div>

        <div class="slam-legend-row">
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-free"></i>Da quet</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-unknown"></i>Chua quet</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-wall"></i>Tuong</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-keepout"></i>Keep-Out</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-dock"></i>Dock</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-astar"></i>A*</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-dwa"></i>DWA</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-dyn"></i>Vat can dong</span>
          <span class="slam-legend-item"><i class="slam-swatch slam-sw-food"></i>Thuc an</span>
        </div>
      </div>

      <!-- RIGHT COLUMN: Duck Eye Camera, Telemetry KPIs, Sim-to-Real Controls, Teleop, NL Mission -->
      <div class="slam-right-col">
        <div class="slam-card slam-cam-card">
          <div class="slam-card-head">
            <span class="slam-card-title">Duck Eye RGB-D Camera (76 deg)</span>
            <div class="slam-cam-switch">
              <button class="slam-cam-btn active" data-slam-cam-view="rgb">RGB+Box</button>
              <button class="slam-cam-btn" data-slam-cam-view="depth">Depth</button>
            </div>
          </div>
          <div class="slam-cam-wrap">
            <canvas id="slam-cam-canvas" width="250" height="116"></canvas>
          </div>
        </div>

        <div class="slam-kpi-grid">
          <div class="slam-kpi-tile">
            <span class="slam-kpi-label">Kham pha</span>
            <strong id="slam-kpi-explored" class="slam-kpi-value">0%</strong>
          </div>
          <div class="slam-kpi-tile">
            <span class="slam-kpi-label">Thuc an / Diem</span>
            <strong id="slam-kpi-food" class="slam-kpi-value">0 / 0</strong>
          </div>
          <div class="slam-kpi-tile">
            <span class="slam-kpi-label">ICP / Drift</span>
            <strong id="slam-kpi-icp" class="slam-kpi-value">0.0 / 0.0 cm</strong>
          </div>
          <div class="slam-kpi-tile">
            <span class="slam-kpi-label">Loop Closures</span>
            <strong id="slam-kpi-lc" class="slam-kpi-value">0</strong>
          </div>
          <div class="slam-kpi-tile">
            <span class="slam-kpi-label">Pin / Trang thai</span>
            <strong id="slam-kpi-battery" class="slam-kpi-value">100% OK</strong>
          </div>
          <div class="slam-kpi-tile">
            <span class="slam-kpi-label">Van toc (vx / wz)</span>
            <strong id="slam-kpi-vel" class="slam-kpi-value">0.00 / 0.00</strong>
          </div>
        </div>

        <div class="slam-card slam-toggles-card">
          <label class="slam-check-item" title="Bat nhieu Odom + hieu chinh bang ICP 2D &amp; Loop Closure">
            <input type="checkbox" id="chk-slam-sim2real" checked />
            <span>Sim-to-Real (Noisy Odom + ICP)</span>
          </label>
          <label class="slam-check-item" title="Bat chuong ngai vat di dong tuan tra + tranh DWA">
            <input type="checkbox" id="chk-slam-dynobs" checked />
            <span>Vat can dong (Patrol)</span>
          </label>
          <label class="slam-check-item" title="Gap thuc an bang mo va mang ve Dock truoc khi an">
            <input type="checkbox" id="chk-slam-carry" />
            <span>Mang ve Dock moi an</span>
          </label>
        </div>

        <div class="slam-actions-grid">
          <button id="btn-slam-toggle-run" class="slam-action-btn primary">Tam dung</button>
          <button id="btn-slam-go-dock" class="slam-action-btn">Ve Dock sac</button>
          <button id="btn-slam-push-test" class="slam-action-btn warn">Day thu (IMU)</button>
          <button id="btn-slam-amcl" class="slam-action-btn">AMCL Dinh vi</button>
          <button id="btn-slam-add-foods" class="slam-action-btn">+3 Thuc an</button>
          <button id="btn-slam-reset-scan" class="slam-action-btn danger">Reset SLAM</button>
        </div>

        <div class="slam-teleop-card">
          <div class="slam-card-head">
            <span class="slam-card-title">Teleop D-Pad (WASD / Mui ten)</span>
            <span class="slam-teleop-hint">Nhan giu de lai</span>
          </div>
          <div id="slam-teleop-pad" class="slam-dpad">
            <span class="slam-dpad-spacer"></span>
            <button class="slam-dpad-btn" data-teleop-cmd="fwd" title="Tien (W / Up)">W</button>
            <span class="slam-dpad-spacer"></span>
            <button class="slam-dpad-btn" data-teleop-cmd="left" title="Re trai (A / Left)">A</button>
            <button class="slam-dpad-btn stop" data-teleop-cmd="stop" title="Dung (Space / S)">STOP</button>
            <button class="slam-dpad-btn" data-teleop-cmd="right" title="Re phai (D / Right)">D</button>
            <span class="slam-dpad-spacer"></span>
            <button class="slam-dpad-btn" data-teleop-cmd="back" title="Lui (S / Down)">S</button>
            <span class="slam-dpad-spacer"></span>
          </div>
        </div>

        <div class="slam-nl-card">
          <div class="slam-nl-input-row">
            <input id="inp-slam-nl-cmd" type="text" placeholder="Lenh mission (vd: kham pha het roi ve dock)" />
            <button id="btn-slam-nl-run" class="slam-mini-btn accent">Chay</button>
          </div>
          <div class="slam-nl-chips">
            <button class="slam-nl-chip" data-slam-nl="tim thuc an va mang ve dock">Tim &amp; ve dock</button>
            <button class="slam-nl-chip" data-slam-nl="kham pha toan bo ban do">Quet full map</button>
            <button class="slam-nl-chip" data-slam-nl="ve dock sac pin">Ve sac pin</button>
          </div>
        </div>

        <div id="slam-event-log" class="slam-event-log" aria-live="polite"></div>
      </div>
    </div>
  </div>
`;
