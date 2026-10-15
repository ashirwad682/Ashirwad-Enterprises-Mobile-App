import React, { useState } from 'react';
import { motion } from 'framer-motion';
import {
  BIHAR_DISTRICTS,
  MAJOR_HUBS,
  PIPELINE_ROUTES,
  GANGA_RIVER_PATH
} from '../data/biharMapData';

export default function BiharOperationsMap({ isMobile }) {
  const [selectedHubId, setSelectedHubId] = useState('patna');
  const [hoveredDistrict, setHoveredDistrict] = useState(null);
  const [hoveredHub, setHoveredHub] = useState(null);
  const [activeFilter, setActiveFilter] = useState('all'); // 'all' | 'north' | 'south' | 'hq'

  const selectedHub = MAJOR_HUBS.find(h => h.id === selectedHubId) || MAJOR_HUBS[0];
  const activeHubForDisplay = hoveredHub || selectedHub;

  // Filtered hubs based on tab selection
  const filteredHubs = MAJOR_HUBS.filter(hub => {
    if (activeFilter === 'hq') return hub.isHQ;
    if (activeFilter === 'north') {
      return ['muzaffarpur', 'darbhanga', 'purnia'].includes(hub.id) || hub.isHQ;
    }
    if (activeFilter === 'south') {
      return ['gaya', 'bhagalpur', 'begusarai', 'bhojpur'].includes(hub.id) || hub.isHQ;
    }
    return true;
  });

  // Calculate coordinates for SVG paths between hubs
  const getHubCoords = (id) => {
    const hub = MAJOR_HUBS.find(h => h.id === id);
    return hub ? hub.coords : [214, 241];
  };

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 1240,
        margin: '0 auto',
        background: 'linear-gradient(180deg, #ffffff 0%, #f8fafc 100%)',
        border: '1.5px solid rgba(10, 29, 83, 0.08)',
        borderRadius: 24,
        boxShadow: '0 20px 45px -10px rgba(10, 29, 83, 0.08), 0 4px 16px rgba(0, 0, 0, 0.03)',
        overflow: 'hidden',
        color: '#0f172a',
        position: 'relative'
      }}
    >
      {/* Top Telemetry Header Bar */}
      <div
        style={{
          padding: isMobile ? '16px 20px' : '20px 28px',
          borderBottom: '1px solid rgba(10, 29, 83, 0.07)',
          background: 'rgba(248, 250, 252, 0.95)',
          display: 'flex',
          flexDirection: isMobile ? 'column' : 'row',
          justifyContent: 'space-between',
          alignItems: isMobile ? 'flex-start' : 'center',
          gap: 16
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              padding: '6px 12px',
              borderRadius: 20,
              background: 'rgba(16, 185, 129, 0.1)',
              border: '1px solid rgba(16, 185, 129, 0.25)'
            }}
          >
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                background: '#10b981',
                boxShadow: '0 0 10px rgba(16, 185, 129, 0.5)',
                display: 'inline-block',
                animation: 'pulseDot 2s infinite'
              }}
            />
            <span style={{ fontSize: 11, fontWeight: 800, letterSpacing: '0.06em', color: '#059669' }}>
              LIVE SATELLITE TELEMETRY
            </span>
          </div>

          <span style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>
            38 Districts Covered • 20+ Monitored Corridors
          </span>
        </div>

        {/* Region Filter Buttons */}
        <div style={{ display: 'flex', gap: 6, background: '#e2e8f0', padding: 4, borderRadius: 12, border: '1px solid #cbd5e1' }}>
          {[
            { id: 'all', label: 'All Operations' },
            { id: 'north', label: 'North Bihar' },
            { id: 'south', label: 'South Bihar' },
            { id: 'hq', label: 'Central HQ' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveFilter(tab.id)}
              style={{
                padding: '6px 12px',
                fontSize: 12,
                fontWeight: activeFilter === tab.id ? 800 : 600,
                color: activeFilter === tab.id ? '#ffffff' : '#475569',
                background: activeFilter === tab.id ? 'linear-gradient(135deg, #ff671f, #e05307)' : 'transparent',
                border: 'none',
                borderRadius: 8,
                cursor: 'pointer',
                boxShadow: activeFilter === tab.id ? '0 2px 8px rgba(255,103,31,0.25)' : 'none',
                transition: 'all 0.2s ease'
              }}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main Grid: Interactive Map + Real-time Telemetry Panel */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: isMobile ? '1fr' : '1.5fr 1fr',
          minHeight: 520
        }}
      >
        {/* Left Column: Authentic Bihar Geographic SVG Map */}
        <div
          style={{
            position: 'relative',
            padding: isMobile ? '16px 8px' : '24px 20px',
            background: 'radial-gradient(ellipse at 50% 50%, rgba(239, 246, 255, 0.9) 0%, rgba(248, 250, 252, 0.5) 100%)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            alignItems: 'center',
            overflow: 'hidden'
          }}
        >
          {/* Subtle Map Coordinate Grid Lines */}
          <div
            style={{
              position: 'absolute',
              inset: 0,
              pointerEvents: 'none',
              backgroundImage: 'radial-gradient(rgba(10, 29, 83, 0.05) 1px, transparent 1px)',
              backgroundSize: '24px 24px'
            }}
          />

          {/* Map Compass & Watermark */}
          <div
            style={{
              position: 'absolute',
              top: 20,
              left: 24,
              pointerEvents: 'none',
              zIndex: 2,
              opacity: 0.9
            }}
          >
            <div style={{ fontSize: 10, fontWeight: 800, color: '#ff671f', letterSpacing: '0.1em' }}>
              PEPSICO SUPPLY CHAIN
            </div>
            <div style={{ fontSize: 14, fontWeight: 900, color: '#0f172a' }}>
              BIHAR OPERATIONS RADAR
            </div>
          </div>

          {/* Hovered District Tooltip HUD */}
          <div
            style={{
              position: 'absolute',
              bottom: 16,
              left: 20,
              zIndex: 3,
              background: 'rgba(255, 255, 255, 0.95)',
              border: '1px solid rgba(10, 29, 83, 0.1)',
              borderRadius: 10,
              padding: '6px 14px',
              fontSize: 12,
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              boxShadow: '0 4px 14px rgba(10, 29, 83, 0.08)',
              pointerEvents: 'none'
            }}
          >
            <span style={{ width: 6, height: 6, borderRadius: '50%', background: hoveredDistrict ? '#ff671f' : '#0284c7' }} />
            <span style={{ color: '#64748b' }}>Zone:</span>
            <strong style={{ color: '#0f172a' }}>
              {hoveredDistrict ? `${hoveredDistrict} District (Active)` : 'Bihar Statewide Logistics (Operational)'}
            </strong>
          </div>

          {/* SVG Map Container */}
          <svg
            viewBox="0 0 530 380"
            style={{
              width: '100%',
              maxWidth: 580,
              height: 'auto',
              maxHeight: 460,
              overflow: 'visible',
              filter: 'drop-shadow(0 10px 20px rgba(10, 29, 83, 0.06))'
            }}
          >
            <defs>
              {/* Pulse glow filter */}
              <filter id="hubGlow" x="-50%" y="-50%" width="200%" height="200%">
                <feGaussianBlur stdDeviation="3" result="coloredBlur"/>
                <feMerge>
                  <feMergeNode in="coloredBlur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>
              <filter id="patnaGlow" x="-100%" y="-100%" width="300%" height="300%">
                <feGaussianBlur stdDeviation="6" result="blur"/>
                <feMerge>
                  <feMergeNode in="blur"/>
                  <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>
              {/* River gradient */}
              <linearGradient id="gangaGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stopColor="#0284c7" stopOpacity="0.7" />
                <stop offset="50%" stopColor="#0ea5e9" stopOpacity="1" />
                <stop offset="100%" stopColor="#0284c7" stopOpacity="0.8" />
              </linearGradient>
            </defs>

            {/* External Border Context Labels */}
            <g opacity="0.85" fontSize="9" fontWeight="700" fill="#64748b">
              {/* Nepal Border */}
              <text x="260" y="42" textAnchor="middle" letterSpacing="2">NEPAL (नेपाल)</text>
              <text x="310" y="24" textAnchor="middle" fill="#0284c7" fontSize="10">काठमाडौँ KATHMANDU</text>
              {/* West (UP) */}
              <text x="35" y="115" textAnchor="start">Gorakhpur गोरखपुर</text>
              <text x="25" y="260" textAnchor="start">Varanasi वाराणसी</text>
              {/* South (Jharkhand) */}
              <text x="240" y="372" textAnchor="middle">JHARKHAND (झारखण्ड)</text>
              <text x="390" y="360" textAnchor="middle">Deoghar देवघर</text>
              {/* East (West Bengal) */}
              <text x="500" y="200" textAnchor="middle">WEST BENGAL</text>
              <text x="495" y="70" textAnchor="middle" fill="#0284c7">SIKKIM</text>
            </g>

            {/* Northern Border Highlight */}
            <path
              d="M 68 85 Q 120 70 170 102 T 260 85 T 385 115 T 485 125"
              fill="none"
              stroke="#ef4444"
              strokeWidth="1.8"
              strokeDasharray="4,3"
              opacity="0.8"
            />

            {/* 38 Bihar Authentic District Polygons */}
            <g id="bihar-districts">
              {BIHAR_DISTRICTS.map(district => {
                const isHovered = hoveredDistrict === district.name;
                return (
                  <path
                    key={district.name}
                    d={district.path}
                    fill={isHovered ? 'rgba(255, 103, 31, 0.22)' : 'rgba(241, 245, 249, 0.95)'}
                    stroke={isHovered ? '#ff671f' : 'rgba(148, 163, 184, 0.6)'}
                    strokeWidth={isHovered ? '1.8' : '0.8'}
                    style={{
                      transition: 'all 0.2s ease',
                      cursor: 'pointer'
                    }}
                    onMouseEnter={() => setHoveredDistrict(district.name)}
                    onMouseLeave={() => setHoveredDistrict(null)}
                  >
                    <title>{district.name} District - PepsiCo Distribution Territory</title>
                  </path>
                );
              })}
            </g>

            {/* River Ganga Flowing Across Bihar */}
            <g id="river-ganga">
              <path
                d={GANGA_RIVER_PATH}
                fill="none"
                stroke="url(#gangaGradient)"
                strokeWidth="3.5"
                strokeLinecap="round"
              />
              <path
                d={GANGA_RIVER_PATH}
                fill="none"
                stroke="#e0f2fe"
                strokeWidth="1.2"
                strokeDasharray="8,16"
                style={{ animation: 'mapDash 12s linear infinite' }}
              />
              <text x="336" y="220" fill="#0284c7" fontSize="8.5" fontWeight="700" letterSpacing="0.6">
                River Ganga (गंगा नदी)
              </text>
            </g>

            {/* Statewide Watermark Label */}
            <text
              x="290"
              y="205"
              textAnchor="middle"
              fill="rgba(10, 29, 83, 0.05)"
              fontSize="34"
              fontWeight="900"
              letterSpacing="6"
              style={{ pointerEvents: 'none', userSelect: 'none' }}
            >
              BIHAR
            </text>

            {/* Logistics Pipeline Arteries (Connecting Hubs to Patna Central) */}
            <g id="pipeline-routes">
              {PIPELINE_ROUTES.map((route, idx) => {
                const fromCoords = getHubCoords(route.from);
                const toCoords = getHubCoords(route.to);
                const isConnectedToSelected =
                  selectedHubId === route.from || selectedHubId === route.to;

                // Subtle curve control point
                const midX = (fromCoords[0] + toCoords[0]) / 2;
                const midY = (fromCoords[1] + toCoords[1]) / 2 - 12;
                const pathD = `M ${fromCoords[0]} ${fromCoords[1]} Q ${midX} ${midY} ${toCoords[0]} ${toCoords[1]}`;

                return (
                  <g key={idx}>
                    {/* Background glow line */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isConnectedToSelected ? '#f0641c' : 'rgba(56, 189, 248, 0.35)'}
                      strokeWidth={isConnectedToSelected ? '2.4' : '1.4'}
                      opacity={isConnectedToSelected ? 0.9 : 0.6}
                    />

                    {/* Animated moving dashed packet */}
                    <path
                      d={pathD}
                      fill="none"
                      stroke={isConnectedToSelected ? '#ffd54f' : '#38bdf8'}
                      strokeWidth={isConnectedToSelected ? '2' : '1.2'}
                      strokeDasharray="5,8"
                      style={{ animation: `mapDash ${route.dur} linear infinite` }}
                    />

                    {/* Moving Delivery Fleet Packet (Truck / Transponder) */}
                    <circle r={isConnectedToSelected ? '3.5' : '2.5'} fill="#ffffff" filter="url(#hubGlow)">
                      <animateMotion
                        path={pathD}
                        dur={route.dur}
                        repeatCount="indefinite"
                        rotate="auto"
                      />
                    </circle>
                  </g>
                );
              })}
            </g>

            {/* Major Logistics Hub Markers */}
            <g id="major-hubs">
              {filteredHubs.map(hub => {
                const [cx, cy] = hub.coords;
                const isSelected = selectedHubId === hub.id;
                const isHovered = hoveredHub?.id === hub.id;
                const isHQ = hub.isHQ;

                return (
                  <g
                    key={hub.id}
                    onClick={() => setSelectedHubId(hub.id)}
                    onMouseEnter={() => setHoveredHub(hub)}
                    onMouseLeave={() => setHoveredHub(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    {/* Concentric Expanding Radar Waves for Patna Central HQ */}
                    {isHQ && (
                      <>
                        <circle cx={cx} cy={cy} r="14" fill="none" stroke="#0066cc" strokeWidth="2" opacity="0.6">
                          <animate attributeName="r" values="8;28" dur="2.4s" repeatCount="indefinite" />
                          <animate attributeName="opacity" values="0.8;0" dur="2.4s" repeatCount="indefinite" />
                        </circle>
                        <circle cx={cx} cy={cy} r="22" fill="none" stroke="#38bdf8" strokeWidth="1.5" opacity="0.4">
                          <animate attributeName="r" values="12;38" dur="2.4s" begin="0.8s" repeatCount="indefinite" />
                          <animate attributeName="opacity" values="0.6;0" dur="2.4s" begin="0.8s" repeatCount="indefinite" />
                        </circle>
                      </>
                    )}

                    {/* Selection / Active Ring */}
                    {(isSelected || isHovered) && (
                      <circle
                        cx={cx}
                        cy={cy}
                        r={isHQ ? 16 : 12}
                        fill="none"
                        stroke={isHQ ? '#38bdf8' : '#f0641c'}
                        strokeWidth="2"
                        strokeDasharray="3,3"
                        style={{ animation: 'spin 6s linear infinite' }}
                      />
                    )}

                    {/* Outer Solid Halo */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHQ ? 9 : 6}
                      fill={isHQ ? '#0066cc' : (isSelected ? '#f0641c' : '#10b981')}
                      stroke="#ffffff"
                      strokeWidth={isHQ ? 2.5 : 1.8}
                      filter={isHQ ? 'url(#patnaGlow)' : 'url(#hubGlow)'}
                    />

                    {/* Inner Core */}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isHQ ? 4 : 2.5}
                      fill={isHQ ? '#38bdf8' : '#ffffff'}
                    />

                    {/* Hub Label Badge */}
                    <g transform={`translate(${cx}, ${cy + (isHQ ? -16 : 14)})`}>
                      <rect
                        x="-48"
                        y="-12"
                        width="96"
                        height={isHQ ? '22' : '18'}
                        rx="9"
                        fill={isSelected ? '#ff671f' : (isHQ ? '#004b93' : '#ffffff')}
                        stroke={isSelected ? '#ffffff' : (isHQ ? '#0284c7' : '#cbd5e1')}
                        strokeWidth={isHQ ? '1.5' : '1'}
                      />
                      <text
                        x="0"
                        y={isHQ ? '2' : '1'}
                        fill={isSelected || isHQ ? '#ffffff' : '#0f172a'}
                        fontSize={isHQ ? '9.5' : '8.5'}
                        fontWeight={isHQ ? '900' : '700'}
                        textAnchor="middle"
                        dominantBaseline="middle"
                      >
                        {hub.name} {isHQ ? '★' : ''}
                      </text>
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Right Column: Live Telemetry Command HUD */}
        <div
          style={{
            padding: isMobile ? '20px 16px' : '28px 24px',
            borderLeft: isMobile ? 'none' : '1px solid rgba(10, 29, 83, 0.08)',
            borderTop: isMobile ? '1px solid rgba(10, 29, 83, 0.08)' : 'none',
            background: '#ffffff',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between'
          }}
        >
          <div>
            {/* Live Hub Telemetry Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
              <div>
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 800,
                    textTransform: 'uppercase',
                    color: activeHubForDisplay.isHQ ? '#004b93' : '#ea580c',
                    letterSpacing: '0.05em'
                  }}
                >
                  {activeHubForDisplay.isHQ ? 'DISTRIBUTION HEADQUARTERS' : 'REGIONAL DISPATCH HUB'}
                </span>
                <h3 style={{ fontSize: 24, fontWeight: 900, margin: '4px 0 0 0', color: '#0f172a' }}>
                  {activeHubForDisplay.name}
                  <span style={{ fontSize: 16, fontWeight: 600, color: '#64748b', marginLeft: 8 }}>
                    ({activeHubForDisplay.hindiName})
                  </span>
                </h3>
              </div>

              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '4px 10px',
                  borderRadius: 8,
                  fontSize: 11,
                  fontWeight: 700,
                  background: 'rgba(16, 185, 129, 0.1)',
                  color: '#059669',
                  border: '1px solid rgba(16, 185, 129, 0.25)'
                }}
              >
                ● {activeHubForDisplay.status}
              </span>
            </div>

            <p style={{ fontSize: 13, color: '#475569', lineHeight: 1.6, margin: '0 0 20px 0' }}>
              {activeHubForDisplay.role}. GPS-tracked fleet dispatch with biometric delivery receipt verification.
            </p>


            {/* Hub Quick-Switcher Buttons */}
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#475569', marginBottom: 8, textTransform: 'uppercase' }}>
                Quick Node Telemetry Focus
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                {MAJOR_HUBS.map(hub => {
                  const isCur = selectedHubId === hub.id;
                  return (
                    <button
                      key={hub.id}
                      onClick={() => setSelectedHubId(hub.id)}
                      style={{
                        padding: '5px 10px',
                        fontSize: 11,
                        fontWeight: isCur ? 800 : 600,
                        background: isCur ? 'rgba(255, 103, 31, 0.12)' : '#f1f5f9',
                        border: isCur ? '1px solid #ff671f' : '1px solid #e2e8f0',
                        color: isCur ? '#ea580c' : '#334155',
                        borderRadius: 8,
                        cursor: 'pointer',
                        transition: 'all 0.15s ease'
                      }}
                    >
                      {hub.name} {hub.isHQ ? '★' : ''}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Security Assurance Stamp */}
          <div
            style={{
              marginTop: 24,
              paddingTop: 16,
              borderTop: '1px solid #f1f5f9',
              display: 'flex',
              alignItems: 'center',
              gap: 12
            }}
          >
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: '50%',
                background: 'rgba(0, 75, 147, 0.08)',
                border: '1px solid rgba(0, 75, 147, 0.2)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 14
              }}
            >
              🛡️
            </div>
            <div>
              <div style={{ fontSize: 12, fontWeight: 800, color: '#0f172a' }}>
                Secure PepsiCo Authorized Protocol
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Zero-leakage, geofenced dispatch across entire state of Bihar.
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
