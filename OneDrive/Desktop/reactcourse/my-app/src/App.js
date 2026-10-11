import './App.css';
import React, { Component } from 'react'
import Navbar from './components/navbar';
import News from './components/new';
import {
  BrowserRouter as Router,
  Switch,
  Route,
} from "react-router-dom";

export default class App extends Component {
  api=process.env.REACT_APP_NEWS_API;
  render() {
    return (
      <div>
        <Router>
        <Navbar />
        <Switch>
          <Route exact path="/">
            <News pageSize={5} api={this.api} key="general" country="in" category="general"/>
          </Route>
          <Route exact path="/business"><News key="business" pageSize={5} api={this.api} country="in" category="business"/></Route>
          <Route exact path="/entertainment"><News key="entertainment" pageSize={5} api={this.api} country="in" category="entertainment"/></Route>
          <Route exact path="/general"><News key="general" pageSize={5} api={this.api} country="in" category="general"/></Route>
          <Route exact path="/health"><News key="health" pageSize={5} api={this.api} country="in" category="health"/></Route>
          <Route exact path="/science"><News key="science" pageSize={5} api={this.api} country="in" category="science"/></Route>
          <Route exact path="/sports"><News key="sports" pageSize={5} api={this.api} country="in" category="sports"/></Route>
          <Route exact path="/technology"><News key="technology" pageSize={5} api={this.api} country="in" category="technology"/></Route>
        </Switch>
        </Router>
      </div>

    )
  }
}



