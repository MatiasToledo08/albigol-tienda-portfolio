// albigol-mobile/screens/DetalleCamiseta.js
import React, { useState, useContext } from 'react';
import { View, Text, Image, Button, Alert, StyleSheet, TouchableOpacity } from 'react-native';
import { CarritoContext } from '../context/CarritoContext';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_URL from '../config';

export default function DetalleCamiseta({ route, navigation }) {
  const { camiseta } = route.params; // viene desde Inicio
  const [talleSeleccionado, setTalleSeleccionado] = useState('');
  const { reemplazarCarrito } = useContext(CarritoContext);
  const filasStock = camiseta.stockPorTalle || [];
  const stockTalleSeleccionado = filasStock.length
    ? Number(filasStock.find((fila) => fila.talle === talleSeleccionado)?.stock || 0)
    : Number(camiseta.stock || 0);

  const onAgregar = async () => {
    if (camiseta.talles?.length && !talleSeleccionado) {
      Alert.alert('Seleccioná un talle');
      return;
    }

    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert('Iniciá sesión', 'Necesitás ingresar para agregar al carrito.');
        return;
      }

      const response = await fetch(
        `${API_URL}/carrito/agregar/${camiseta._id}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ talle: talleSeleccionado }),
        }
      );

      const data = await response.json();

      if (!response.ok) {
        Alert.alert("Error", data.mensaje || "No se pudo agregar al carrito");
        return;
      }

      const carritoResponse = await fetch(`${API_URL}/carrito`, { headers: { Authorization: `Bearer ${token}` } });
      const productos = await carritoResponse.json();
      if (carritoResponse.ok) reemplazarCarrito(productos);
      Alert.alert('✅ Agregado al carrito', `${camiseta.nombre}${talleSeleccionado ? ` (${talleSeleccionado})` : ''}`);
    } catch (error) {
      console.error("Error al agregar al carrito:", error);
      Alert.alert("Error", "No se pudo conectar al servidor");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>{camiseta.nombre}</Text>
      {camiseta.imagen ? <Image source={{ uri: camiseta.imagen }} style={styles.imagen} /> : <View style={[styles.imagen, { backgroundColor: '#30363d' }]} />}
      {camiseta.marca ? <Text>Marca: {camiseta.marca}</Text> : null}
      {camiseta.equipo ? <Text>Equipo: {camiseta.equipo}</Text> : null}
      <Text>Precio: ${camiseta.precio}</Text>
      <Text>Stock: {camiseta.stock}</Text>

      {camiseta.talles?.length ? <>
        <Text style={{ marginTop: 10 }}>Talle o variante</Text>
        <View style={styles.select}>
          {camiseta.talles.map((t) => {
            const disponible = filasStock.length ? Number(filasStock.find((fila) => fila.talle === t)?.stock || 0) : Number(camiseta.stock || 0);
            return (
            <TouchableOpacity
              key={t}
              onPress={() => disponible > 0 && setTalleSeleccionado(t)}
              disabled={disponible < 1}
              style={[styles.talleBtn, talleSeleccionado === t && styles.talleSel]}
            >
              <Text>{t}{filasStock.length ? ` (${disponible})` : ''}{disponible < 1 ? ' · agotado' : ''}</Text>
            </TouchableOpacity>
            );
          })}
        </View>
      </> : null}

      <Button title="🛒 Agregar al carrito" onPress={onAgregar} disabled={!camiseta.stock || (camiseta.talles?.length && (!talleSeleccionado || stockTalleSeleccionado < 1))} />
      <Button title="⬅️ Volver" onPress={() => navigation.goBack()} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { padding: 16 },
  titulo: { fontSize: 20, fontWeight: '700', marginBottom: 8 },
  imagen: { width: '100%', height: 220, marginBottom: 8, borderRadius: 8 },
  select: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 10 },
  talleBtn: { padding: 8, borderWidth: 1, borderRadius: 6, marginRight: 8 },
  talleSel: { backgroundColor: '#e6f2ff', borderColor: '#007bff' },
});
