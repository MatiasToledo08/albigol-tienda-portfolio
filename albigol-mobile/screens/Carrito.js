import React, { useCallback, useContext, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Button, FlatList, Image, Linking, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CarritoContext } from '../context/CarritoContext';
import API_URL from '../config';

const pausa = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export default function Carrito({ navigation }) {
  const { carrito, vaciarCarrito, reemplazarCarrito } = useContext(CarritoContext);
  const [cargando, setCargando] = useState(true);
  const [pagando, setPagando] = useState(false);
  const [checkoutPendiente, setCheckoutPendiente] = useState(false);
  const [actualizandoId, setActualizandoId] = useState(null);
  const polling = useRef(false);
  const activo = useRef(true);

  const cargarCarrito = useCallback(async () => {
    const token = await AsyncStorage.getItem('token');
    if (!token) {
      reemplazarCarrito([]);
      setCargando(false);
      return;
    }
    try {
      const response = await fetch(`${API_URL}/carrito`, { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.mensaje || 'No se pudo cargar el carrito.');
      reemplazarCarrito(data);
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo conectar con la tienda.');
    } finally {
      setCargando(false);
    }
  }, [reemplazarCarrito]);

  const consultarPago = useCallback(async (externalReference, token) => {
    if (polling.current) return;
    polling.current = true;
    setPagando(true);
    const limite = Date.now() + 20 * 60 * 1000;

    try {
      while (Date.now() < limite) {
        await pausa(15000);
        const response = await fetch(`${API_URL}/api/pagos/estado-checkout`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
          body: JSON.stringify({ externalReference }),
        });
        const data = await response.json();

        if (response.ok && data.aprobado) {
          await AsyncStorage.removeItem('checkoutExternalReference');
          setCheckoutPendiente(false);
          vaciarCarrito();
          setPagando(false);
          if (data.incidenciaStock) {
            Alert.alert('Pago aprobado', 'La compra quedó registrada. Tenemos que confirmar la disponibilidad y te contactaremos para resolverlo.');
          } else {
            Alert.alert('¡Compra realizada!', 'Tu pago fue aprobado, el carrito se vació y la compra ya figura en tu historial.');
          }
          navigation.navigate('Inicio');
          return;
        }

        if (response.ok && ['rejected', 'cancelled', 'refunded'].includes(data.estado)) {
          await AsyncStorage.removeItem('checkoutExternalReference');
          setCheckoutPendiente(false);
          setPagando(false);
          Alert.alert(data.estado === 'rejected' ? 'Pago rechazado' : 'Pago cancelado', 'El carrito sigue guardado para que puedas volver a intentar.');
          return;
        }
      }
      setPagando(false);
      Alert.alert('Pago pendiente', 'Todavía no llegó la confirmación. Podés tocar “Consultar pago” cuando vuelvas de Mercado Pago.');
    } catch (error) {
      console.error('Error al consultar el pago:', error);
      setPagando(false);
      Alert.alert('No pudimos consultar el pago', 'El carrito sigue guardado. Volvé a intentar consultar cuando tengas conexión.');
    } finally {
      polling.current = false;
    }
  }, [navigation, vaciarCarrito]);

  useFocusEffect(useCallback(() => {
    activo.current = true;
    cargarCarrito();
    (async () => {
      const reference = await AsyncStorage.getItem('checkoutExternalReference');
      const token = await AsyncStorage.getItem('token');
      if (reference && activo.current) setCheckoutPendiente(true);
      if (reference && token && activo.current) void consultarPago(reference, token);
    })();
    return () => { activo.current = false; };
  }, [cargarCarrito, consultarPago]));

  const eliminar = async (itemId) => {
    const token = await AsyncStorage.getItem('token');
    try {
      const response = await fetch(`${API_URL}/carrito/eliminar/${itemId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.mensaje || 'No se pudo eliminar el producto.');
      await cargarCarrito();
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo conectar con la tienda.');
    }
  };

  const cambiarCantidad = async (item, cantidad) => {
    const token = await AsyncStorage.getItem('token');
    setActualizandoId(String(item._id));
    try {
      const response = await fetch(`${API_URL}/carrito/item/${item._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ cantidad }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.mensaje || 'No se pudo cambiar la cantidad.');
      await cargarCarrito();
    } catch (error) {
      Alert.alert('Error', error.message || 'No se pudo conectar con la tienda.');
    } finally {
      setActualizandoId(null);
    }
  };

  const total = carrito.reduce((sum, item) => {
    if (item.esPersonalizada) return sum + (Number(item.precioCalculado) || 0);
    return sum + (Number(item.camiseta?.precio) || 0) * (Number(item.cantidad) || 1);
  }, 0);

  const iniciarPago = async () => {
    const token = await AsyncStorage.getItem('token');
    if (!token) return Alert.alert('Iniciá sesión', 'Necesitás ingresar para pagar.');
    setPagando(true);
    try {
      const response = await fetch(`${API_URL}/api/pagos/crear-preferencia`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({}),
      });
      const data = await response.json();
      if (!response.ok || !data.init_point || !data.externalReference) throw new Error(data.error || 'No se pudo iniciar el pago.');
      await AsyncStorage.setItem('checkoutExternalReference', data.externalReference);
      setCheckoutPendiente(true);
      await Linking.openURL(data.init_point);
      void consultarPago(data.externalReference, token);
    } catch (error) {
      setPagando(false);
      Alert.alert('No se pudo iniciar el pago', error.message || 'Revisá tu conexión e intentá otra vez.');
    }
  };

  const consultarPagoPendiente = async () => {
    const [reference, token] = await Promise.all([
      AsyncStorage.getItem('checkoutExternalReference'),
      AsyncStorage.getItem('token'),
    ]);
    if (reference && token) void consultarPago(reference, token);
    else Alert.alert('Sin pago pendiente', 'No encontramos un pago para consultar.');
  };

  const formatoPrecio = (valor) => `$${Number(valor || 0).toLocaleString('es-AR')}`;

  return (
    <View style={{ flex: 1, padding: 16, backgroundColor: '#0d1117' }}>
      {cargando ? <ActivityIndicator size="large" color="#009ee3" /> : (
        <FlatList
          data={carrito}
          keyExtractor={(item) => String(item._id)}
          ListEmptyComponent={<View style={{ alignItems: 'center', padding: 28 }}><Text style={{ color: '#fff', fontSize: 18, marginBottom: 10 }}>Tu carrito está vacío</Text><Button title="Volver a la tienda" onPress={() => navigation.navigate('Inicio')} /></View>}
          renderItem={({ item }) => {
            const camiseta = item.camiseta || {};
            const nombre = item.esPersonalizada ? `Camiseta personalizada (${item.personalizacion?.modeloBase || 'Equipo'})` : camiseta.nombre || 'Camiseta';
            const precio = item.esPersonalizada ? Number(item.precioCalculado) || 0 : (Number(camiseta.precio) || 0) * (Number(item.cantidad) || 1);
            const imagen = item.personalizacion?.imagenFrente || item.personalizacion?.imagenBase64 || camiseta.imagen;
            return (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12, padding: 12, backgroundColor: '#161b22', borderRadius: 10 }}>
                {!!imagen && <Image source={{ uri: imagen }} style={{ width: 76, height: 76, borderRadius: 8, resizeMode: 'contain', backgroundColor: '#0d1117' }} />}
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#fff', fontWeight: '700' }}>{nombre}</Text>
                  <Text style={{ color: '#c9d1d9', marginTop: 4 }}>{item.talle ? `Talle / variante: ${item.talle} · ` : ''}Cantidad: {item.cantidad}</Text>
                  <Text style={{ color: '#58a6ff', marginTop: 4 }}>{formatoPrecio(precio)}</Text>
                  {!item.esPersonalizada && <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 8 }}>
                    <TouchableOpacity disabled={pagando || item.cantidad <= 1 || actualizandoId === String(item._id)} onPress={() => cambiarCantidad(item, item.cantidad - 1)}><Text style={{ color: '#fff', fontSize: 20 }}>−</Text></TouchableOpacity>
                    <Text style={{ color: '#fff' }}>{item.cantidad}</Text>
                    <TouchableOpacity disabled={pagando || actualizandoId === String(item._id)} onPress={() => cambiarCantidad(item, item.cantidad + 1)}><Text style={{ color: '#fff', fontSize: 20 }}>+</Text></TouchableOpacity>
                  </View>}
                </View>
                <Button title="Quitar" color="#d73a49" disabled={pagando} onPress={() => eliminar(item._id)} />
              </View>
            );
          }}
          ListFooterComponent={<View style={{ paddingVertical: 12 }}>
            <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700', marginBottom: 12 }}>Total: {formatoPrecio(total)}</Text>
            <Button title={pagando ? 'Esperando confirmación de Mercado Pago…' : 'Pagar con Mercado Pago'} onPress={iniciarPago} disabled={pagando || cargando || carrito.length === 0} color="#009ee3" />
            <View style={{ height: 10 }} />
            {checkoutPendiente && <Button title="Consultar pago pendiente" onPress={consultarPagoPendiente} disabled={pagando} />}
          </View>}
        />
      )}
    </View>
  );
}
