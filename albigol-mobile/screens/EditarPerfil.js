import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import API_URL from "../config";

export default function EditarPerfil({ navigation }) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    const cargarUsuario = async () => {
      const data = await AsyncStorage.getItem("usuario");
      if (data) {
        const usuario = JSON.parse(data);
        setNombre(usuario.nombre || "");
        setEmail(usuario.email || "");
      }
    };
    cargarUsuario();
  }, []);

  const guardarCambios = async () => {
    try {
      const token = await AsyncStorage.getItem("token");
      if (!token) {
        Alert.alert("Error", "Token no encontrado. Por favor, iniciá sesión nuevamente.");
        return;
      }

      const body = { nombre, email };
      if (password.trim() !== "") {
        body.password = password;
      }

      if (password && password.length < 8) {
        Alert.alert("Contraseña corta", "La contraseña debe tener al menos 8 caracteres.");
        return;
      }

      const res = await fetch(`${API_URL}/perfil`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(body),
      });

      const data = await res.json();

      if (!res.ok) {
        Alert.alert("Error", data.msg || "No se pudo actualizar el perfil");
        return;
      }

      const usuarioActualizado = {
        ...data.usuario,
        email, // lo conservamos del estado actual
      };
      await AsyncStorage.setItem("usuario", JSON.stringify(usuarioActualizado));

      Alert.alert("✅ Cambios guardados", "Tu perfil fue actualizado correctamente.");
      navigation.goBack();
    } catch (error) {
      console.error("Error al actualizar perfil:", error);
      Alert.alert("Error", "Ocurrió un error inesperado.");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>Editar Perfil</Text>

      <TextInput
        placeholder="Nombre"
        placeholderTextColor="#999"
        style={styles.input}
        value={nombre}
        onChangeText={setNombre}
      />

      <TextInput
        placeholder="Email"
        placeholderTextColor="#999"
        style={styles.input}
        value={email}
        editable={false}
      />

      <TextInput
        placeholder="Nueva contraseña (opcional)"
        placeholderTextColor="#999"
        secureTextEntry
        style={styles.input}
        value={password}
        onChangeText={setPassword}
      />

      <TouchableOpacity style={styles.btn} onPress={guardarCambios}>
        <Text style={styles.btnText}>Guardar cambios</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.btn, { backgroundColor: "#6c757d" }]}
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.btnText}>Cancelar</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0d1117",
    padding: 20,
    justifyContent: "center",
  },
  titulo: {
    fontSize: 24,
    fontWeight: "bold",
    color: "#fff",
    marginBottom: 20,
    textAlign: "center",
  },
  input: {
    backgroundColor: "#161b22",
    padding: 12,
    marginBottom: 15,
    borderRadius: 8,
    color: "#fff",
  },
  btn: {
    backgroundColor: "#007bff",
    padding: 15,
    borderRadius: 8,
    alignItems: "center",
    marginBottom: 10,
  },
  btnText: {
    color: "#fff",
    fontWeight: "bold",
    fontSize: 16,
  },
});
