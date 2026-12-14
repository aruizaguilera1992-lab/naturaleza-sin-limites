import {describe,it,expect} from 'vitest';
import {collectionBaseUrl,parseReceivedCents} from './collections';
describe('Cobros: céntimos y entorno',()=>{
 it('acepta parcial y total con céntimos exactos sin redondear entradas inválidas',()=>{expect(parseReceivedCents('63')).toBe(6300);expect(parseReceivedCents('20,01')).toBe(2001);expect(parseReceivedCents('0.01')).toBe(1);expect(parseReceivedCents('1.001')).toBeNull();expect(parseReceivedCents('0')).toBeNull();expect(parseReceivedCents('-1')).toBeNull();});
 it('el QR local lleva a HTTPS de este borrador y live al dominio canónico',()=>{expect(collectionBaseUrl('http://localhost:8080','sandbox')).toBe('https://id-preview-3--e8067521-0f87-494a-b789-e89c9f7b9922.lovable.app');expect(collectionBaseUrl('http://localhost:8080','live')).toBe('https://naturalezasinlimites.es');expect(()=>collectionBaseUrl('https://evil.test','sandbox')).toThrow();});
});
