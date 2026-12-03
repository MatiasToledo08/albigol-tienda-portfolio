import React from 'react';
import UbicacionCodigoPostal from './UbicacionCodigoPostal';

export const DIRECCION_ENVIO_VACIA = {
  calle: '',
  numero: '',
  pisoDepartamento: '',
  departamento: '',
  localidad: '',
  provincia: '',
  codigoPostal: '',
  telefono: '',
  referencias: '',
};

const CAMPOS_DIRECCION = [
  { name: 'calle', label: 'Calle', required: true, maxLength: 120, autoComplete: 'address-line1' },
  { name: 'numero', label: 'Altura', required: true, maxLength: 20, autoComplete: 'address-line2' },
  { name: 'pisoDepartamento', label: 'Piso / unidad del domicilio', maxLength: 40, autoComplete: 'address-line2' },
  { name: 'departamento', label: 'Departamento / partido', maxLength: 100, autoComplete: 'address-level3' },
  { name: 'localidad', label: 'Localidad', required: true, maxLength: 100, autoComplete: 'address-level2' },
  { name: 'provincia', label: 'Provincia', required: true, maxLength: 100, autoComplete: 'address-level1' },
  { name: 'codigoPostal', label: 'Código postal', required: true, maxLength: 8, autoComplete: 'postal-code' },
  { name: 'telefono', label: 'Teléfono de contacto', maxLength: 30, autoComplete: 'tel' },
  { name: 'referencias', label: 'Referencias para encontrar el domicilio', maxLength: 180, autoComplete: 'off' },
];

export default function DireccionEnvioCampos({ direccion, onChange, disabled = false, requiredAddress = true, idPrefix = 'direccion-envio' }) {
  return (
    <div className="shipping-address-fields">
      {CAMPOS_DIRECCION.map((campo) => (
        <div className={`shipping-address-field ${campo.name === 'referencias' ? 'wide' : ''}`} key={campo.name}>
          <label htmlFor={`${idPrefix}-${campo.name}`}>{campo.label}{campo.required ? ' *' : ''}</label>
          <input
            id={`${idPrefix}-${campo.name}`}
            name={campo.name}
            type="text"
            value={direccion?.[campo.name] || ''}
            onChange={(event) => onChange((actual) => ({ ...actual, [campo.name]: event.target.value }))}
            required={campo.required && (requiredAddress || !['calle', 'numero'].includes(campo.name))}
            maxLength={campo.maxLength}
            autoComplete={campo.autoComplete}
            disabled={disabled}
          />
          {campo.name === 'codigoPostal' && <UbicacionCodigoPostal
            codigoPostal={direccion?.codigoPostal}
            localidadActual={direccion?.localidad}
            provinciaActual={direccion?.provincia}
            departamentoActual={direccion?.departamento}
            disabled={disabled}
            onSeleccionar={(ubicacion) => onChange((actual) => ({
              ...actual,
              departamento: ubicacion.departamento || '',
              localidad: ubicacion.localidad,
              provincia: ubicacion.provincia,
            }))}
          />}
        </div>
      ))}
    </div>
  );
}
