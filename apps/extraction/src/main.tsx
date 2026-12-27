import { mountApp } from 'core/app';
import { ExtractionApp } from './ExtractionApp';
import './extraction.css';

mountApp(<ExtractionApp />, { offline: true });
