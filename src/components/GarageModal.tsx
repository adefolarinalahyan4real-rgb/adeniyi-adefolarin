import { useMemo, useState } from 'react';
import { Check, Lock, Palette, Wrench, X } from 'lucide-react';
import { CAR_SKINS } from '../game/data/achievements';
import { CAR_PAINT_PALETTE, CARS, getCarById, getUpgradeCost } from '../game/data/cars';
import { renderCarPreviewDataUrl } from '../game/phaser/carTextures';
import { CarSkinId, CarUpgrades, SaveData } from '../game/types';
import { CoinSvg } from './Icons';

interface GarageModalProps {
  save: SaveData;
  onClose: () => void;
  onSelectOrBuyCar: (carId: string) => void;
  onPaintCar: (carId: string, color: string) => void;
  onEquipOrBuySkin: (skinId: CarSkinId) => void;
  onUpgradePart: (carId: string, part: keyof CarUpgrades) => void;
}

export function GarageModal({
  save,
  onClose,
  onSelectOrBuyCar,
  onPaintCar,
  onEquipOrBuySkin,
  onUpgradePart,
}: GarageModalProps) {
  const [viewingCarId, setViewingCarId] = useState(save.selectedCarId);
  const car = getCarById(viewingCarId);
  const owned = save.purchasedCars.includes(car.id);
  const selected = save.selectedCarId === car.id;
  const worldLocked = save.unlockedWorld < car.unlockWorld;
  const currentColor = save.carColors[car.id] ?? car.defaultColor;
  const currentSkin = save.carSkins[car.id] ?? 'solid';
  const upgrades = save.carUpgrades[car.id] ?? { engine: 0, turbo: 0, tires: 0, brakes: 0 };

  const previewUrl = useMemo(
    () => renderCarPreviewDataUrl(car.shape, currentColor, car.accentColor, currentSkin),
    [car.shape, currentColor, car.accentColor, currentSkin]
  );

  const statRows: Array<{ label: string; base: number; bonus: number; part: keyof CarUpgrades }> = [
    { label: 'Top Speed (Engine)', base: car.stats.topSpeed, bonus: upgrades.engine * 3.5, part: 'engine' },
    { label: 'Acceleration (Turbo)', base: car.stats.acceleration, bonus: upgrades.turbo * 4, part: 'turbo' },
    { label: 'Handling (Tires)', base: car.stats.handling, bonus: upgrades.tires * 3.5, part: 'tires' },
    { label: 'Braking (Brakes)', base: car.stats.braking, bonus: upgrades.brakes * 4, part: 'brakes' },
  ];

  return (
    <div className="fixed inset-0 z-40 bg-[#04070E]/90 flex items-center justify-center p-3 sm:p-6">
      <div className="w-full max-w-5xl max-h-[92vh] bg-[#0D1526] border border-sky-500/35 rounded-2xl flex flex-col overflow-hidden shadow-[0_24px_80px_rgba(0,0,0,0.65)] racing-panel-in">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-sky-500/15 via-transparent to-orange-500/10">
          <div>
            <h2 className="font-display text-2xl font-bold text-white tracking-wide">
              CAR GARAGE (15 VEHICLES)
            </h2>
            <p className="text-xs text-slate-300">
              Buy cars, customize paint & skins, and tune performance
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 bg-[#070B14] border border-yellow-400/35 px-3 py-1.5 rounded-lg font-mono-num text-sm font-bold text-yellow-300">
              <CoinSvg className="w-4 h-4" />
              {save.coins.toLocaleString()}
            </span>
            <button
              type="button"
              aria-label="Close Garage"
              onClick={onClose}
              className="w-9 h-9 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 overflow-hidden">
          {/* Left: 15 Cars List */}
          <div className="lg:col-span-5 border-b lg:border-b-0 lg:border-r border-slate-800 p-4 overflow-y-auto arcade-scroll max-h-60 lg:max-h-none flex flex-col gap-2">
            {CARS.map((c) => {
              const isOwned = save.purchasedCars.includes(c.id);
              const isSelected = save.selectedCarId === c.id;
              const isViewing = viewingCarId === c.id;
              const locked = !isOwned && save.unlockedWorld < c.unlockWorld;

              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setViewingCarId(c.id)}
                  className={`p-3 rounded-xl border text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                    isViewing
                      ? 'bg-sky-500/20 border-sky-400 text-white'
                      : 'bg-slate-800/70 border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="w-3.5 h-3.5 rounded-sm border border-white/40"
                        style={{ backgroundColor: save.carColors[c.id] ?? c.defaultColor }}
                      />
                      <span className="font-display font-bold text-sm text-white">{c.name}</span>
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {isSelected
                        ? 'Equipped'
                        : isOwned
                          ? 'Owned'
                          : locked
                            ? `Unlocks World ${c.unlockWorld}`
                            : `${c.price} Coins`}
                    </div>
                  </div>
                  {isSelected ? (
                    <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : locked ? (
                    <Lock className="w-4 h-4 text-slate-500 shrink-0" />
                  ) : null}
                </button>
              );
            })}
          </div>

          {/* Right: Car Showroom, Paint, Skins, Upgrades */}
          <div className="lg:col-span-7 p-5 overflow-y-auto arcade-scroll flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-950/65 border border-slate-800 rounded-xl p-4">
              <div className="flex items-center gap-4">
                <div className="w-28 h-20 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center p-2">
                  <img src={previewUrl} alt={car.name} className="w-full h-auto object-contain" />
                </div>
                <div>
                  <h3 className="font-display text-2xl font-bold text-white">{car.name}</h3>
                  <p className="text-xs text-slate-400 max-w-xs">{car.tagline}</p>
                </div>
              </div>

              <div>
                {selected ? (
                  <span className="px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400 text-emerald-300 font-display font-bold text-sm inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    EQUIPPED
                  </span>
                ) : owned ? (
                  <button
                    type="button"
                    onClick={() => onSelectOrBuyCar(car.id)}
                    className="px-5 py-2.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-display font-bold text-sm cursor-pointer"
                  >
                    SELECT CAR
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={worldLocked || save.coins < car.price}
                    onClick={() => onSelectOrBuyCar(car.id)}
                    className="px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-sm flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {worldLocked ? (
                      <>
                        <Lock className="w-4 h-4" />
                        World {car.unlockWorld}
                      </>
                    ) : (
                      <>
                        <CoinSvg className="w-4 h-4" />
                        BUY ({car.price})
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Paint Color Swatches */}
            <div>
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300 mb-2">
                <Palette className="w-4 h-4 text-sky-400" />
                Paint Color
              </div>
              <div className="flex flex-wrap gap-2">
                {CAR_PAINT_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    disabled={!owned}
                    aria-label={`Paint car ${hex}`}
                    onClick={() => onPaintCar(car.id, hex)}
                    className={`w-8 h-8 rounded-lg border-2 cursor-pointer disabled:opacity-40 transition-transform ${
                      currentColor === hex ? 'border-white scale-110' : 'border-slate-700'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
            </div>

            {/* Unlockable Skins */}
            <div>
              <div className="text-xs font-bold text-slate-300 mb-2">Body Skins</div>
              <div className="flex flex-wrap gap-2">
                {CAR_SKINS.map((sk) => {
                  const unlocked = save.unlockedSkins.includes(sk.id);
                  const active = currentSkin === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      disabled={!owned || (!unlocked && save.coins < sk.price)}
                      onClick={() => onEquipOrBuySkin(sk.id)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45 ${
                        active
                          ? 'bg-amber-500 border-amber-300 text-slate-950'
                          : 'bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: sk.swatchColor }} />
                      <span>{sk.name}</span>
                      {!unlocked && <span className="font-mono-num text-amber-300">({sk.price})</span>}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4 Performance Upgrades */}
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <Wrench className="w-4 h-4 text-amber-400" />
                Performance Upgrades
              </div>
              {statRows.map((row) => {
                const lvl = upgrades[row.part];
                const cost = getUpgradeCost(lvl);
                const totalPct = Math.min(100, Math.round(row.base + row.bonus));
                return (
                  <div
                    key={row.part}
                    className="bg-slate-800/60 border border-slate-700/80 rounded-xl p-3 flex items-center justify-between gap-4"
                  >
                    <div className="flex-1">
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-semibold text-white">{row.label}</span>
                        <span className="font-mono-num text-sky-300">
                          {totalPct}/100 · Lv {lvl}/5
                        </span>
                      </div>
                      <div className="h-2.5 bg-slate-950 rounded-full overflow-hidden">
                        <div
                          className="h-full bg-amber-400 transition-[width] duration-200"
                          style={{ width: `${totalPct}%` }}
                        />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!owned || lvl >= 5 || save.coins < cost}
                      onClick={() => onUpgradePart(car.id, row.part)}
                      className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-700 text-slate-950 disabled:text-slate-400 font-display font-bold text-xs whitespace-nowrap cursor-pointer disabled:cursor-not-allowed"
                    >
                      {lvl >= 5 ? 'MAX' : `UPGRADE (${cost})`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
