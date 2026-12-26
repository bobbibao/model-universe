import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '#platform/auth/access.decorator.js';
import {
  CARRIER_GATEWAY,
  type IArea,
  type ICarrierGateway,
} from '../../application/shipments/ports/carrier-gateway.interface.js';
import {
  DELIVERY_SETTINGS,
  type IDeliverySettings,
} from '../../application/settings/ports/delivery-settings.interface.js';
import {
  GEOCODER,
  type IAddressSuggestion,
  type IGeocoder,
} from '../../application/quotes/ports/geocoder.interface.js';
import {
  type IShippingOptions,
  SHIPPING_OPTIONS,
} from '../../application/settings/ports/shipping-options.interface.js';
import type { IShowroom } from '../../domain/settings/delivery-setup.js';
import {
  areasResponseSchema,
  deliveryConfigResponseSchema,
  type FindPlaceDto,
  findPlaceSchema,
  type ListCommunesDto,
  listCommunesSchema,
  type ListDistrictsDto,
  listDistrictsSchema,
  type ListProvincesDto,
  listProvincesSchema,
  type LocateDto,
  locateSchema,
  placeResponseSchema,
  type SearchAddressDto,
  searchAddressSchema,
  suggestionsResponseSchema,
} from '../dto/address.dto.js';
import { showroomAnswerSchema } from '../dto/delivery-setup.dto.js';
import { LimitRequests } from '#platform/http/request-limit.decorator.js';

/** What the address form needs. It hands questions on to the carrier and the map, so nothing sits in between. */
@ApiTags('shipping')
@Public()
@Controller({ path: 'shipping', version: '1' })
export class ShippingController {
  constructor(
    @Inject(CARRIER_GATEWAY) private readonly carriers: ICarrierGateway,
    @Inject(GEOCODER) private readonly geocoder: IGeocoder,
    @Inject(DELIVERY_SETTINGS) private readonly settings: IDeliverySettings,
    @Inject(SHIPPING_OPTIONS) private readonly options: IShippingOptions,
  ) {}

  @Get('config')
  @ApiOperation({ summary: 'How the page lets customers choose an address' })
  @ApiOkResponse({ standardSchema: deliveryConfigResponseSchema })
  config() {
    return {
      hasAreas: this.carriers.isEnabled,
      codLimitVnd: this.options.codLimitVnd,
      mapStyleUrl: this.geocoder.mapStyleUrl,
    };
  }

  @Get('provinces')
  @ApiOperation({ summary: 'The provinces the carriers know' })
  @ApiOkResponse({ standardSchema: areasResponseSchema })
  provinces(@Query({ schema: listProvincesSchema }) { level }: ListProvincesDto): Promise<readonly IArea[]> {
    return this.carriers.listProvinces(level === '2' ? 2 : 3);
  }

  @Get('districts')
  @ApiOperation({ summary: 'The districts of a province' })
  @ApiOkResponse({ standardSchema: areasResponseSchema })
  districts(@Query({ schema: listDistrictsSchema }) { province }: ListDistrictsDto): Promise<readonly IArea[]> {
    return this.carriers.listDistricts(province);
  }

  @Get('communes')
  @ApiOperation({ summary: 'The wards of a district, or of a province with two levels' })
  @ApiOkResponse({ standardSchema: areasResponseSchema })
  communes(
    @Query({ schema: listCommunesSchema }) { district, province = '' }: ListCommunesDto,
  ): Promise<readonly IArea[]> {
    return this.carriers.listCommunes(district === undefined ? { provinceCode: province } : { districtCode: district });
  }

  @Get('address-suggestions')
  @LimitRequests({ name: 'find-address', max: 600 })
  @ApiOperation({ summary: 'Find an address by a few words of it' })
  @ApiOkResponse({ standardSchema: suggestionsResponseSchema })
  search(
    @Query({ schema: searchAddressSchema }) { q, province, level }: SearchAddressDto,
  ): Promise<IAddressSuggestion[]> {
    return this.geocoder.search(q, { provinceName: province || null, isTwoLevel: level === '2' });
  }

  @Get('place')
  @LimitRequests({ name: 'find-address', max: 600 })
  @ApiOperation({ summary: 'The position and the area names of a chosen suggestion' })
  @ApiOkResponse({ standardSchema: placeResponseSchema })
  async place(@Query({ schema: findPlaceSchema }) { id, level }: FindPlaceDto) {
    return { place: await this.geocoder.findPlace(id, level === '2') };
  }

  @Get('reverse')
  @LimitRequests({ name: 'find-address', max: 600 })
  @ApiOperation({ summary: 'The address under a pin on the map' })
  @ApiOkResponse({ standardSchema: placeResponseSchema })
  async reverse(@Query({ schema: locateSchema }) { lat, lng, level }: LocateDto) {
    return { place: await this.geocoder.locate({ latitude: lat, longitude: lng }, level === '2') };
  }

  @Get('showroom')
  @ApiOperation({ summary: 'Where customers collect orders' })
  @ApiOkResponse({ standardSchema: showroomAnswerSchema })
  async showroom(): Promise<{ readonly showroom: IShowroom | null }> {
    return { showroom: await this.settings.findShowroom() };
  }
}
