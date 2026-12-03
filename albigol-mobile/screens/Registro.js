import React, { useState } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  Alert,
  StyleSheet,
} from "react-native";
import API_URL from "../config";

export default function Registro({ navigation }) {
  const [nombre, setNombre] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const handleRegister = async () => {
    if (!nombre.trim() || !email.trim() || !password) {
      Alert.alert("⚠️ Completá todos los campos");
      return;
    }
    if (password.length < 8) {
      Alert.alert("Contraseña corta", "La contraseña debe tener al menos 8 caracteres.");
      return;
    }

    try {
      const res = await fetch(`${API_URL}/registro`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombre: nombre.trim(), email: email.trim().toLowerCase(), password }),
      });

      const data = await res.json();

      if (res.ok) {
        Alert.alert("✅ Registro exitoso", "Ahora podés iniciar sesión");
        navigation.replace("Login");
      } else {
        Alert.alert("❌ Error", data.mensaje || "No se pudo registrar");
      }
    } catch (error) {
      console.error("Error en registro:", error);
      Alert.alert("❌ Error", "No se pudo conectar al servidor");
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.titulo}>Crear Cuenta</Text>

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
        onChangeText={setEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />

      <TextInput
        placeholder="Contraseña"
        placeholderTextColor="#999"
        secureTextEntry
        style={styles.input}
        value={password}
        onChangeText={setPassword}
      />

      <TouchableOpacity style={styles.btn} onPress={handleRegister}>
        <Text style={styles.btnText}>Registrarme</Text>
      </TouchableOpacity>

      <TouchableOpacity onPress={() => navigation.navigate("Login")}>
        <Text style={styles.link}>¿Ya tenés cuenta? Iniciá sesión</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 20, backgroundColor: "#0d1117" },
  titulo: { fontSize: 24, fontWeight: "bold", marginBottom: 20, color: "#fff", textAlign: "center" },
  input: { backgroundColor: "#161b22", padding: 10, marginBottom: 15, borderRadius: 5, color: "#fff" },
  btn: { backgroundColor: "#28a745", padding: 15, borderRadius: 5, alignItems: "center", marginBottom: 10 },
  btnText: { color: "#fff", fontWeight: "bold" },
  link: { color: "#58a6ff", textAlign: "center" },
});
