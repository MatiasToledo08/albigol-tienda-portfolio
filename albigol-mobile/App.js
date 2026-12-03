import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import Inicio from './screens/Inicio';
import DetalleCamiseta from './screens/DetalleCamiseta';
import Carrito from './screens/Carrito';
import { CarritoProvider } from './context/CarritoContext';
import Login from './screens/Login';
import Registro from './screens/Registro';
import Historial from "./screens/Historial";
import Perfil from "./screens/Perfil";
import EditarPerfil from "./screens/EditarPerfil";

const Stack = createNativeStackNavigator();

export default function App() {
  const [pantallaInicial, setPantallaInicial] = useState(null);

  useEffect(() => {
    AsyncStorage.getItem('token')
      .then((token) => setPantallaInicial(token ? 'Inicio' : 'Login'))
      .catch(() => setPantallaInicial('Login'));
  }, []);

  return (
    <CarritoProvider>
      {!pantallaInicial ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0d1117' }}>
          <ActivityIndicator size="large" color="#58a6ff" />
        </View>
      ) : <NavigationContainer>
        <Stack.Navigator initialRouteName={pantallaInicial}>
          <Stack.Screen name="Login" component={Login} />
          <Stack.Screen name="Registro" component={Registro} />
          <Stack.Screen
            name="Inicio"
            component={Inicio}
            options={{ title: 'ALBIGOL · Artículos deportivos' }}
          />
          <Stack.Screen name="Historial" component={Historial} />
          <Stack.Screen name="Perfil" component={Perfil} />
          <Stack.Screen name="EditarPerfil" component={EditarPerfil} />
          <Stack.Screen
            name="DetalleCamiseta"
            component={DetalleCamiseta}
            options={{ title: 'Detalle de producto' }}
          />
          <Stack.Screen
            name="Carrito"
            component={Carrito}
            options={{ title: 'Tu Carrito' }}
          />
        </Stack.Navigator>
      </NavigationContainer>}
    </CarritoProvider>
  );
}
