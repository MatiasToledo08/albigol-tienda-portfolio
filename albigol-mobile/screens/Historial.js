import React, { useEffect, useState } from "react";
import { View, Text, Image, FlatList, StyleSheet, ActivityIndicator, Alert } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import API_URL from "../config";

export default function Historial() {
  const [ordenes, setOrdenes] = useState([]);
  const [loading, setLoading] = useState(true);

  // 🔹 Función para sacar fecha desde el ObjectId
  const getDateFromObjectId = (objectId) => {
    const timestamp = parseInt(objectId.substring(0, 8), 16) * 1000;
    return new Date(timestamp).toLocaleDateString();
  };

  useEffect(() => {
    const fetchHistorial = async () => {
      try {
        const token = await AsyncStorage.getItem("token");
        if (!token) {
          Alert.alert("Error", "Debes iniciar sesión para ver tu historial");
          return;
        }

        const response = await fetch(`${API_URL}/ordenes`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
        });

        const data = await response.json();

        if (!response.ok) {
          Alert.alert("Error", data.mensaje || "No se pudo obtener el historial");
          return;
        }

        setOrdenes(data);
      } catch (error) {
        console.error("Error cargando historial:", error);
        Alert.alert("Error", "No se pudo conectar al servidor");
      } finally {
        setLoading(false);
      }
    };

    fetchHistorial();
  }, []);

  if (loading) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#007bff" />
      </View>
    );
  }

  if (ordenes.length === 0) {
    return (
      <View style={styles.container}>
        <Text style={styles.empty}>No tienes compras todavía 🛒</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={ordenes}
        keyExtractor={(item) => item._id}
        renderItem={({ item }) => {
          const total = Number(item.total) || item.productos.reduce((sum, p) =>
            sum + (Number(p.precioCalculado) || (Number(p.precioUnitario ?? p.camiseta?.precio) || 0) * (Number(p.cantidad) || 1)), 0);

          return (
            <View style={styles.card}>
              <Text style={styles.titulo}>Orden #{item._id}</Text>
              <Text style={styles.fecha}>
                Fecha: {getDateFromObjectId(item._id)}
              </Text>
              <Text style={styles.producto}>Pago: {item.paymentStatus === 'refunded' ? 'Reintegrado' : item.paymentStatus === 'approved' || item.paymentId ? 'Aprobado' : 'A confirmar'}</Text>
              {item.incidenciaStock ? <Text style={styles.producto}>{item.incidenciaStock}</Text> : null}
              {item.productos.map((prod, i) => (
                <View key={i} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                  {(prod.imagenProducto || prod.camiseta?.imagen || prod.detallesCustom?.[0]?.imagenFrente) ? <Image source={{ uri: prod.imagenProducto || prod.camiseta?.imagen || prod.detallesCustom?.[0]?.imagenFrente }} style={{ width: 44, height: 44, borderRadius: 6, marginRight: 10, resizeMode: 'contain' }} /> : null}
                  <Text style={styles.producto}>{prod.nombreProducto || prod.camiseta?.nombre || 'Camiseta personalizada'}{prod.talle ? ` · Talle / variante: ${prod.talle}` : ''} · Cant: {prod.cantidad}</Text>
                </View>
              ))}
              <Text style={styles.total}>Total: ${total.toLocaleString('es-AR')}</Text>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0d1117",
    padding: 16,
  },
  card: {
    backgroundColor: "#161b22",
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  titulo: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 16,
  },
  fecha: {
    color: "#aaa",
    fontSize: 12,
    marginBottom: 5,
  },
  producto: {
    color: "#c9d1d9",
    fontSize: 14,
  },
  total: {
    color: "#58a6ff",
    fontWeight: "bold",
    marginTop: 6,
  },
  empty: {
    color: "#fff",
    textAlign: "center",
    marginTop: 50,
    fontSize: 16,
  },
});
