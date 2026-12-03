// albigol-mobile/screens/Inicio.js
import React, { useState, useLayoutEffect, useContext } from 'react';
import { View, Text, FlatList, TouchableOpacity, Image, StyleSheet, ActivityIndicator } from 'react-native';
import { CarritoContext } from '../context/CarritoContext';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import API_URL from '../config';

export default function Inicio({ navigation }) {
  const [productos, setProductos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const { carrito, reemplazarCarrito } = useContext(CarritoContext);

  const cerrarSesion = React.useCallback(async () => {
    await AsyncStorage.multiRemove(['token', 'usuario', 'checkoutExternalReference']);
    reemplazarCarrito([]);
    navigation.replace('Login');
  }, [navigation, reemplazarCarrito]);

  useFocusEffect(React.useCallback(() => {
    let activo = true;
    const cargar = async () => {
      try {
        const [resProductos, token] = await Promise.all([
          fetch(`${API_URL}/camisetas`),
          AsyncStorage.getItem('token'),
        ]);
        const datos = await resProductos.json();
        if (activo) setProductos(Array.isArray(datos) ? datos : []);
        if (token) {
          const resCarrito = await fetch(`${API_URL}/carrito`, { headers: { Authorization: `Bearer ${token}` } });
          const productos = await resCarrito.json();
          if (activo && resCarrito.ok) reemplazarCarrito(productos);
        }
      } catch (err) {
        console.error('Error al cargar la tienda:', err);
      } finally {
        if (activo) setCargando(false);
      }
    };
    cargar();
    return () => { activo = false; };
  }, [reemplazarCarrito]));

  const renderItem = ({ item }) => (
    <TouchableOpacity
      style={styles.card}
      onPress={() => navigation.navigate('DetalleCamiseta', { camiseta: item })}
    >
      {item.imagen ? <Image source={{ uri: item.imagen }} style={styles.imagen} /> : <View style={[styles.imagen, { backgroundColor: '#30363d' }]} />}
      <View style={styles.info}>
        <Text style={styles.nombre}>{item.nombre}</Text>
        <Text style={styles.precio}>${item.precio}</Text>
      </View>
    </TouchableOpacity>
  );

  // 👇 Botones en el header
  useLayoutEffect(() => {
    navigation.setOptions({
      headerLeft: () => (
        <TouchableOpacity onPress={cerrarSesion} accessibilityRole="button" accessibilityLabel="Cerrar sesión">
          <Text style={{ color: '#d73a49', fontWeight: 'bold', marginRight: 8 }}>Salir</Text>
        </TouchableOpacity>
      ),
      headerRight: () => (
        <View style={{ flexDirection: 'row' }}>
          {/* Botón Mis compras */}
          <TouchableOpacity onPress={() => navigation.navigate("Historial")}>
            <Text style={{ color: "green", marginRight: 10, fontWeight: "bold", fontSize: 12 }}>
              Compras
            </Text>
          </TouchableOpacity>

          {/* Botón Carrito */}
          <TouchableOpacity onPress={() => navigation.navigate('Carrito')}>
            <Text style={{ marginRight: 10, color: '#007bff', fontWeight: 'bold', fontSize: 12 }}>
              Carrito ({carrito.reduce((total, item) => total + (Number(item.cantidad) || 1), 0)})
            </Text>
          </TouchableOpacity>

          {/* Botón Mi Perfil */}
          <TouchableOpacity onPress={() => navigation.navigate("Perfil")}>
            <Text style={{ marginRight: 8, color: "#58a6ff", fontWeight: "bold", fontSize: 12 }}>
              Perfil
            </Text>
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation, carrito, cerrarSesion]);

  if (cargando) return <View style={styles.container}><ActivityIndicator size="large" color="#58a6ff" /></View>;

  return (
    <View style={styles.container}>
      <FlatList
        data={productos}
        keyExtractor={(item) => item._id}
        renderItem={renderItem}
        contentContainerStyle={styles.lista}
        ListEmptyComponent={<Text style={styles.empty}>Todavía no hay productos en el catálogo.</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: '#0d1117',
    flex: 1,
  },
  lista: {
    padding: 16,
  },
  card: {
    backgroundColor: '#161b22',
    borderRadius: 10,
    marginBottom: 16,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
  },
  imagen: {
    width: 90,
    height: 90,
    resizeMode: 'cover',
  },
  info: {
    padding: 12,
    flex: 1,
  },
  nombre: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: 'bold',
  },
  precio: {
    color: '#c9d1d9',
    fontSize: 14,
    marginTop: 4,
  },
  empty: { color: '#c9d1d9', textAlign: 'center', marginTop: 32 },
});
