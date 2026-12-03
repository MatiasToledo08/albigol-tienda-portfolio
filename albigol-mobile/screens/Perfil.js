import React, { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Image,
  Alert,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { MaterialIcons } from "@expo/vector-icons";

export default function Perfil({ navigation }) {
  const [usuario, setUsuario] = useState(null);

  useEffect(() => {
    const cargarUsuario = async () => {
      try {
        const data = await AsyncStorage.getItem("usuario");
        if (data) {
          setUsuario(JSON.parse(data));
        } else {
          setUsuario(null);
        }
      } catch (error) {
        console.error("Error cargando usuario:", error);
        setUsuario(null);
      }
    };

    cargarUsuario();
  }, []);

  const cerrarSesion = async () => {
    await AsyncStorage.removeItem("token");
    await AsyncStorage.removeItem("usuario");
    navigation.replace("Login");
  };

  if (!usuario) {
    return (
      <View style={styles.container}>
        <ActivityIndicator size="large" color="#58a6ff" />
        <Text style={styles.loading}>Cargando perfil...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Imagen de avatar (puede ser fija por ahora) */}
      <Image
        source={{ uri: "https://cdn-icons-png.flaticon.com/512/3135/3135715.png" }}
        style={styles.avatar}
      />

      <Text style={styles.titulo}>{usuario.nombre || "Usuario"}</Text>

      <View style={styles.infoBox}>
        {usuario.email && (
          <View style={styles.infoRow}>
            <MaterialIcons name="email" size={20} color="#58a6ff" />
            <Text style={styles.value}>{usuario.email}</Text>
          </View>
        )}

        {usuario.rol && (
          <View style={styles.infoRow}>
            <MaterialIcons name="security" size={20} color="#58a6ff" />
            <Text style={styles.value}>{usuario.rol}</Text>
          </View>
        )}

        {/* Fecha de login (guardada en AsyncStorage en el login) */}
        {usuario.ultimoLogin && (
          <View style={styles.infoRow}>
            <MaterialIcons name="schedule" size={20} color="#58a6ff" />
            <Text style={styles.value}>
              Último login: {usuario.ultimoLogin}
            </Text>
          </View>
        )}
      </View>

      {/* Botones extra */}
      <TouchableOpacity
  style={[styles.boton, { backgroundColor: "#007bff" }]}
  onPress={() => navigation.navigate("EditarPerfil")}
>
  <Text style={styles.textoBoton}>Editar Perfil</Text>
</TouchableOpacity>


      <TouchableOpacity
        style={[styles.boton, { backgroundColor: "green" }]}
        onPress={() => navigation.navigate("Historial")}
      >
        <Text style={styles.textoBoton}>Mis Compras</Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.botonCerrar} onPress={cerrarSesion}>
        <Text style={styles.textoBoton}>Cerrar sesión</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0d1117",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 15,
  },
  titulo: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#ffffff",
    marginBottom: 20,
  },
  infoBox: {
    width: "100%",
    backgroundColor: "#161b22",
    borderRadius: 10,
    padding: 20,
    marginBottom: 20,
  },
  infoRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 15,
  },
  value: {
    color: "#c9d1d9",
    fontSize: 16,
    marginLeft: 10,
  },
  boton: {
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    marginBottom: 10,
  },
  textoBoton: {
    color: "#ffffff",
    fontWeight: "bold",
    fontSize: 16,
    textAlign: "center",
  },
  botonCerrar: {
    backgroundColor: "#d73a49",
    paddingVertical: 12,
    paddingHorizontal: 30,
    borderRadius: 8,
    marginTop: 10,
  },
  loading: {
    marginTop: 10,
    color: "#c9d1d9",
  },
});
