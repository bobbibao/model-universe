import type { MapOptions, Map as ShopMap, Marker } from 'maplibre-gl';
import { useTranslations } from 'next-intl';
import { type RefObject, useCallback, useEffect, useRef } from 'react';
import { answerOf, visitorApi } from '@/lib/api/visitor-api';

export interface IPosition {
  readonly latitude: number;
  readonly longitude: number;
}

const HO_CHI_MINH_CITY: IPosition = { latitude: 10.7769, longitude: 106.7009 };
const CITY_ZOOM = 11;
const DOOR_ZOOM = 16;
const FLIGHT_SPEED = 1.4;

/** Without a map key of the shop: OpenStreetMap drawn by OpenFreeMap, which asks for no key and sets no limit. */
const FREE_STYLE_URL = 'https://tiles.openfreemap.org/styles/bright';

const styleUrlOfShop = async (): Promise<string> => {
  try {
    return (await answerOf(visitorApi().GET('/api/v1/shipping/config'))).mapStyleUrl ?? FREE_STYLE_URL;
  } catch {
    return FREE_STYLE_URL;
  }
};

const createPin = (): HTMLElement => {
  const pin = document.createElement('div');
  pin.className = 'address-pin';
  pin.append(document.createElement('span'));
  return pin;
};

interface IAddressMapOptions {
  readonly isOpen: boolean;
  /** Where the pin of the address is, if it has one. */
  readonly position: IPosition | null;
  /** The customer put the pin there. */
  readonly onPick: (position: IPosition) => void;
}

export interface IAddressMap {
  readonly element: RefObject<HTMLDivElement | null>;
  readonly isShown: () => boolean;
  /** Flies to an area without saying that the address is there. */
  readonly show: (position: IPosition, zoom: number) => void;
}

/** The map with a pin on the door, there while it is open. */
export const useAddressMap = ({ isOpen, position, onPick }: IAddressMapOptions): IAddressMap => {
  const t = useTranslations('address');
  const element = useRef<HTMLDivElement>(null);
  const shown = useRef<{ readonly map: ShopMap; readonly pin: Marker }>(undefined);
  const latest = useRef({ position, onPick });
  useEffect(() => {
    latest.current = { position, onPick };
  });

  useEffect(() => {
    if (!isOpen) return undefined;
    let isGone = false;
    const locale: MapOptions['locale'] = {
      'Map.Title': t('mapTitle'),
      'Marker.Title': t('mapPin'),
      'NavigationControl.ZoomIn': t('mapZoomIn'),
      'NavigationControl.ZoomOut': t('mapZoomOut'),
      'NavigationControl.ResetBearing': t('mapResetBearing'),
      'AttributionControl.ToggleAttribution': t('mapAttribution'),
    };
    const open = async (): Promise<void> => {
      const [library, style] = await Promise.all([
        import('maplibre-gl'),
        styleUrlOfShop(),
        import('maplibre-gl/dist/maplibre-gl.css'),
      ]);
      if (isGone || !element.current) return;
      const { latitude, longitude } = latest.current.position ?? HO_CHI_MINH_CITY;
      const map = new library.Map({
        ...{ container: element.current, style, locale, center: [longitude, latitude], scrollZoom: false },
        zoom: latest.current.position ? DOOR_ZOOM : CITY_ZOOM,
        attributionControl: { compact: true },
      });
      map.addControl(new library.NavigationControl({ showCompass: false }), 'top-right');
      const pin = new library.Marker({ element: createPin(), draggable: true, anchor: 'bottom' })
        .setLngLat([longitude, latitude])
        .addTo(map);
      pin.on('dragend', () => {
        const { lat, lng } = pin.getLngLat();
        latest.current.onPick({ latitude: lat, longitude: lng });
      });
      map.on('click', ({ lngLat }) => {
        pin.setLngLat(lngLat);
        latest.current.onPick({ latitude: lngLat.lat, longitude: lngLat.lng });
      });
      shown.current = { map, pin };
    };
    // Without the map the areas and the street are still there.
    open().catch(() => undefined);
    return () => {
      isGone = true;
      shown.current?.map.remove();
      shown.current = undefined;
    };
    // The words of the page do not change while it is open.
  }, [isOpen]);

  useEffect(() => {
    if (!position || !shown.current) return;
    const { map, pin } = shown.current;
    const center: [number, number] = [position.longitude, position.latitude];
    pin.setLngLat(center);
    map.easeTo({ center, zoom: Math.max(map.getZoom(), DOOR_ZOOM) });
  }, [position?.latitude, position?.longitude]);

  const show = useCallback<IAddressMap['show']>(({ latitude, longitude }, zoom) => {
    shown.current?.pin.setLngLat([longitude, latitude]);
    shown.current?.map.flyTo({ center: [longitude, latitude], zoom, speed: FLIGHT_SPEED });
  }, []);
  const isShown = useCallback(() => shown.current !== undefined, []);

  return { element, isShown, show };
};
